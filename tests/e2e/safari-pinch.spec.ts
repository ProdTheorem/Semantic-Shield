import { expect, test, type Page } from '@playwright/test';

/*
 * These tests run in Chrome with made-up gesture events in the order WebKit sends them.
 * They cannot replace a real trackpad pinch in Safari, which has to be tried by hand.
 */

type Step = { gesture?: [type: string, scale: number]; wheel?: number; wait?: number };

/** Sends the steps one per frame. Returns whether the browser was told not to zoom the page, per event. */
const send = (page: Page, steps: Step[]) =>
  page.evaluate(async (list) => {
    const stage = document.getElementById('stage') as HTMLElement;
    const { left, top, width, height } = stage.getBoundingClientRect();
    const at = { clientX: left + width / 2, clientY: top + height / 2 };
    const target = document.elementFromPoint(at.clientX, at.clientY) ?? stage;
    const options = { bubbles: true, cancelable: true };
    const prevented: boolean[] = [];
    for (const { gesture, wheel, wait } of list) {
      if (gesture) {
        const event = Object.assign(new Event(gesture[0], options), { scale: gesture[1], ...at });
        target.dispatchEvent(event);
        prevented.push(event.defaultPrevented);
      }
      if (wheel !== undefined) {
        const event = new WheelEvent('wheel', { ...options, ...at, ctrlKey: true, deltaY: wheel });
        target.dispatchEvent(event);
        prevented.push(event.defaultPrevented);
      }
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      await new Promise(requestAnimationFrame);
    }
    return prevented;
  }, steps);

/** The same pinch, as each browser reports it: `count` steps of `delta`. */
const chromePinch = (delta: number, count: number): Step[] => Array.from({ length: count }, () => ({ wheel: delta }));
const safariPinch = (delta: number, count: number): Step[] => [
  { gesture: ['gesturestart', 1] },
  ...Array.from({ length: count }, (_, i): Step => ({ gesture: ['gesturechange', Math.exp((-delta * (i + 1)) / 100)] })),
  { gesture: ['gestureend', Math.exp((-delta * count) / 100)] },
];

const boxes = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [(card as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

const atRest = (page: Page) => page.waitForTimeout(900);

/** Opens a fresh page with no pull, so it rests exactly where the pinch left it instead of on a level. */
async function open(page: Page, feel: Record<string, number>): Promise<void> {
  await page.goto('/?topic=one-second&view=list');
  await page.evaluate((value) => localStorage.setItem('semantic-shield.feel.3', JSON.stringify(value)), feel);
  await page.reload();
  await page.mouse.move(640, 400);
  await atRest(page);
}

async function result(page: Page, steps: Step[], feel: Record<string, number> = { pull: 0 }): Promise<string[]> {
  await open(page, feel);
  await send(page, steps);
  await atRest(page);
  return boxes(page);
}

test('Chrome: a pinch still zooms by deltaY / 110 x the pinch setting', async ({ page }) => {
  // 11 x -5 at pinch 1 is half a level, and at pinch 2 a whole level, which is also what Enter does.
  const half = await result(page, chromePinch(-5, 11), { pull: 0, pinch: 1 });
  const whole = await result(page, chromePinch(-5, 11), { pull: 0, pinch: 2 });
  await open(page, { pull: 0 });
  const start = await boxes(page);
  await page.keyboard.press('Enter');
  await atRest(page);
  // Eleven steps of 0.1 add up to a hair over 1, which already picks a card one level further in.
  // The topic and its cards show how far the zoom went, so only those are compared.
  const outer = (all: string[]) => all.filter((box) => /^0(\.\d+)? /.test(box));
  expect(outer(whole)).toEqual(outer(await boxes(page)));
  expect(outer(half)).not.toEqual(outer(whole));
  expect(outer(half)).not.toEqual(outer(start));
});

test('Safari: a pinch lands exactly where the same pinch lands in Chrome', async ({ page }) => {
  for (const pinch of [0.6, 1.2]) {
    const chrome = await result(page, chromePinch(-5, 9), { pull: 0, pinch });
    const safari = await result(page, safariPinch(-5, 9), { pull: 0, pinch });
    expect(safari, `pinch ${pinch}`).toEqual(chrome);
  }
});

test('Safari: with the default feel, letting go settles on the nearest level', async ({ page }) => {
  await open(page, {});
  const start = await boxes(page);
  await send(page, safariPinch(-5, 6));
  await atRest(page);
  expect(await boxes(page), 'a small pinch falls back').toEqual(start);
  await send(page, safariPinch(-5, 14));
  await atRest(page);
  const inside = await boxes(page);
  expect(inside, 'a larger pinch goes in').not.toEqual(start);
  await send(page, safariPinch(5, 14));
  await atRest(page);
  expect(await boxes(page), 'pinching the other way leaves').toEqual(start);
});

test('Safari: the page is told not to zoom, for every event of the pinch', async ({ page }) => {
  await open(page, {});
  const prevented = await send(page, safariPinch(-5, 5));
  expect(prevented).toHaveLength(7);
  expect(prevented.every(Boolean)).toBe(true);
});

test('a pinch reported both ways counts once, and Ctrl+wheel works again afterwards', async ({ page }) => {
  const once = await result(page, safariPinch(-5, 9));
  const both = safariPinch(-5, 9).map((step): Step => ({ ...step, wheel: -5 }));
  expect(await result(page, both)).toEqual(once);

  const more = await result(page, [...safariPinch(-5, 9), { wait: 200 }, ...chromePinch(-5, 5)]);
  expect(more).toEqual(await result(page, chromePinch(-5, 14)));
});
