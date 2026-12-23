import { expect, test, type Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const arrived = (page: Page) => page.waitForTimeout(1500);
const focused = (page: Page) => page.locator('.card[data-focus="true"] .card-title').first();
const link = (page: Page, name: string) => page.getByRole('button', { name });
const endings = (page: Page) => page.locator('.link-line[data-shown="true"][marker-end]');

const boxes = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [(card as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

/** Frame times, plus the heights of the cards two linked cards sit in, for a while. */
const record = (page: Page, forMs: number) =>
  page.evaluate(
    (duration) =>
      new Promise<{ frames: number[]; heights: number[][] }>((resolve) => {
        const cards = ['0.0', '0.1'].map((id) => document.querySelector(`[data-id="${id}"]`) as HTMLElement);
        const frames: number[] = [];
        const heights: number[][] = [];
        const start = performance.now();
        let last = start;
        const watch = (now: number): void => {
          frames.push(now - last);
          last = now;
          heights.push(cards.map((card) => card.getBoundingClientRect().height));
          if (now - start < duration) requestAnimationFrame(watch);
          else resolve({ frames: frames.slice(1), heights });
        };
        requestAnimationFrame(watch);
      }),
    forMs,
  );

/**
 * How far the first card moved in total, and the frames in which it moved too far at once: more than
 * 35% of that range in a normal frame. After a long frame the springs rightly catch up, so there the
 * limit grows with the time that passed, up to the 50 ms the engine allows for one step.
 */
const jumps = ({ frames, heights }: Awaited<ReturnType<typeof record>>) => {
  const own = heights.map((both) => both[0] ?? 0);
  const range = Math.max(...own) - Math.min(...own);
  const found = frames.flatMap((ms, i) => {
    const moved = Math.abs((own[i + 1] ?? NaN) - (own[i] ?? NaN)) / range;
    return moved < 0.35 * Math.min(2.5, Math.max(1, ms / 20)) ? [] : [`${(moved * 100).toFixed(0)}% in ${ms.toFixed(0)} ms`];
  });
  return { range, found };
};

/** From the topic to the butter, inside the ingredients. */
const toButter = async (page: Page): Promise<void> => {
  await page.goto('/?topic=swedish-pancakes');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await arrived(page);
  await expect(focused(page)).toHaveText('Butter');
};

test('a link can be followed by click, and Escape returns before it goes up', async ({ page }) => {
  await toButter(page);
  const start = await boxes(page);
  await link(page, 'Go to Eggs and melted butter').click();
  await arrived(page);
  await expect(focused(page)).toHaveText('Eggs and melted butter');
  await expect(page.locator('#status')).toHaveText(/^Make the batter: Eggs and melted butter.*Escape returns to Butter$/);
  await expect(link(page, 'Linked from Butter')).toBeVisible();
  await press(page, 'Escape');
  await arrived(page);
  expect(await boxes(page)).toEqual(start);
  await press(page, 'Escape');
  await arrived(page);
  await expect(focused(page)).toHaveText('Ingredients');
});

test('a link can be followed by keyboard, with the other keys still working', async ({ page }) => {
  await toButter(page);
  await press(page, 'Tab', 'Tab');
  await expect(link(page, 'Go to Heat the pan')).toBeFocused();
  await press(page, 'ArrowUp');
  await expect(focused(page)).toHaveText('Salt');
  await press(page, 'ArrowDown');
  await expect(focused(page)).toHaveText('Butter');
  await press(page, 'Tab');
  // Not the second one, where the keyboard was before.
  await expect(link(page, 'Go to Eggs and melted butter')).toBeFocused();
  await press(page, 'Enter');
  await arrived(page);
  await expect(page.locator('#status')).toHaveText(/Escape returns to Butter$/);
});

test('names are shown for cards out of view, lines go to the closest visible card', async ({ page }) => {
  await toButter(page);
  await expect(link(page, 'Go to')).toHaveCount(2);
  await expect(endings(page)).toHaveCount(0);
  await press(page, 'Escape', 'ArrowDown', 'ArrowDown');
  await arrived(page);
  await expect(focused(page)).toHaveText('Let it rest');
  await expect(endings(page)).toHaveCount(1);
  // The linked card is two levels down, inside the closed card "Make the batter".
  const [line, card] = await Promise.all([
    endings(page).evaluate((path) => {
      const { bottom, right, top, left } = path.getBoundingClientRect();
      return { bottom, right, top, left };
    }),
    page.locator('[data-id="0.1"]').boundingBox(),
  ]);
  expect(line.left).toBeCloseTo((card?.x ?? 0) + (card?.width ?? 0), 0);
  expect(line.top).toBeGreaterThan(card?.y ?? Infinity);
  expect(line.top).toBeLessThan((card?.y ?? 0) + (card?.height ?? 0));
});

test('turning back halfway carries on from where the cards are', async ({ page }) => {
  await toButter(page);
  const start = await boxes(page);
  const recording = record(page, 2200);
  await link(page, 'Go to Eggs and melted butter').click();
  await page.waitForTimeout(250);
  await press(page, 'Escape');
  const { range, found } = jumps(await recording);
  expect(range).toBeGreaterThan(100);
  expect(found).toEqual([]);
  await arrived(page);
  expect(await boxes(page)).toEqual(start);
});

test('pinching during a journey takes over', async ({ page }) => {
  await toButter(page);
  await link(page, 'Go to Eggs and melted butter').click();
  await page.locator('#stage').dispatchEvent('wheel', { deltaY: 5, ctrlKey: true });
  await arrived(page);
  await expect(page.locator('#trail')).toHaveText('Swedish pancakes');
});

for (const browser of ['Chrome', 'Safari']) {
  test(`${browser}: a pinch beside the cards takes over a journey without a jump`, async ({ page }) => {
    await toButter(page);
    const start = await boxes(page);
    const recording = record(page, 2000);
    // Follow the link and, a few frames later, pinch back in from where the pointer is: on the name.
    const prevented = await page.evaluate(async (safari) => {
      const name = document.querySelector('.link-tags[data-shown="true"] .link') as HTMLElement;
      const { x, y } = name.getBoundingClientRect();
      const at = { clientX: x + 5, clientY: y + 5 };
      const options = { bubbles: true, cancelable: true };
      const seen: boolean[] = [];
      const send = (event: Event): void => {
        (document.elementFromPoint(at.clientX, at.clientY) ?? document.body).dispatchEvent(event);
        seen.push(event.defaultPrevented);
      };
      const gesture = (type: string, scale: number): void =>
        send(Object.assign(new Event(type, options), { scale, ...at }));
      name.click();
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      if (safari) gesture('gesturestart', 1);
      for (let i = 1; i <= 14; i++) {
        if (safari) gesture('gesturechange', Math.exp((5 * i) / 100));
        else send(new WheelEvent('wheel', { ...options, ...at, ctrlKey: true, deltaY: -5 }));
        await new Promise(requestAnimationFrame);
      }
      if (safari) gesture('gestureend', Math.exp(70 / 100));
      return seen;
    }, browser === 'Safari');
    expect(prevented.every(Boolean), 'the page itself does not zoom').toBe(true);
    const { range, found } = jumps(await recording);
    expect(range).toBeGreaterThan(50);
    expect(found).toEqual([]);
    await arrived(page);
    expect(await boxes(page), 'back among the ingredients').toEqual(start);
    await expect(page.locator('#status')).not.toHaveText(/Escape returns/);
  });
}

test('with reduced motion the journey skips the way there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toButter(page);
  const recording = record(page, 500);
  await link(page, 'Go to Eggs and melted butter').click();
  const { heights } = await recording;
  // Straight from one list to the other: the overview with both cards side by side never appears.
  const overview = heights.filter(([from = 0, to = 0]) => from > 40 && from < 400 && to > 40 && to < 400);
  expect(overview.length).toBeLessThanOrEqual(2);
  await expect(focused(page)).toHaveText('Eggs and melted butter');
});

test('criterion 1 holds while following links', async ({ page }, info) => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  await toButter(page);
  const recording = record(page, 5000);
  for (let round = 0; round < 3; round++) {
    await link(page, 'Go to Eggs and melted butter').click();
    await page.waitForTimeout(800);
    await press(page, 'Escape');
    await page.waitForTimeout(800);
  }
  const { frames, heights } = await recording;
  frames.sort((a, b) => a - b);
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  const moved = new Set(heights.map((both) => Math.round(both[0] ?? 0))).size;
  const result = `links: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${frames.at(-1)?.toFixed(1)}`;
  info.annotations.push({ type: 'frames', description: result });
  console.log(result);
  expect(moved, 'the cards really were moving').toBeGreaterThan(50);
  expect(quick).toBeGreaterThanOrEqual(0.95);
});
