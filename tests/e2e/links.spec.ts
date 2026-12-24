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

/** From the topic to the butter, inside the ingredients. */
const toButter = async (page: Page): Promise<void> => {
  await page.goto('/?topic=swedish-pancakes&view=list');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await arrived(page);
  await expect(focused(page)).toHaveText('Butter');
};

test('a link can be followed by click, and Escape returns before it goes up', async ({ page }) => {
  // The test moves the clock, so the cards get the same 1.5 s on every machine, however slowly it draws.
  await page.clock.install({ time: 0 });
  const arrive = () => page.clock.runFor(1500);
  await toButter(page);
  await arrive();
  const start = await boxes(page);
  await link(page, 'Go to Eggs and melted butter').click();
  await arrive();
  await expect(focused(page)).toHaveText('Eggs and melted butter');
  await expect(page.locator('#status')).toHaveText(/^Make the batter: Eggs and melted butter.*Escape returns to Butter$/);
  await expect(link(page, 'Linked from Butter')).toBeVisible();
  await press(page, 'Escape');
  await arrive();
  expect(await boxes(page)).toEqual(start);
  await press(page, 'Escape');
  await arrive();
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

/** Pinches where the pointer is, on the name of the first link, the way each browser reports it. */
const pinchStep = (page: Page, browser: string, step: number) =>
  page.evaluate(
    ([safari, count]) => {
      const name = document.querySelector('.link') as HTMLElement;
      const { x, y } = name.getBoundingClientRect();
      const at = { clientX: x + 5, clientY: y + 5 };
      const options = { bubbles: true, cancelable: true };
      const send = (event: Event): boolean => {
        (document.elementFromPoint(at.clientX, at.clientY) ?? document.body).dispatchEvent(event);
        return event.defaultPrevented;
      };
      if (!safari) return send(new WheelEvent('wheel', { ...options, ...at, ctrlKey: true, deltaY: -5 }));
      const gesture = (type: string, scale: number): boolean =>
        send(Object.assign(new Event(type, options), { scale, ...at }));
      return (count > 0 || gesture('gesturestart', 1)) && gesture('gesturechange', Math.exp((5 * (count + 1)) / 100));
    },
    [browser === 'Safari', step] as const,
  );

const TICK = 48;
const TICKS = 45;
const PINCHES = 14;

/**
 * Ways to break off a journey. All lead back to where it started, and all come while the cards are
 * far from where they were heading, so that snapping there would be a large jump.
 */
const interruptions: Record<string, (page: Page, tick: number) => Promise<void>> = {
  'Escape while zooming out': async (page, tick) => {
    if (tick === 2) await press(page, 'Escape');
  },
  'Escape while crossing': async (page, tick) => {
    if (tick === 7) await press(page, 'Escape');
  },
};
for (const browser of ['Chrome', 'Safari']) {
  interruptions[`pinching beside the cards in ${browser}`] = async (page, tick) => {
    const step = tick - 1;
    if (step < 0 || step >= PINCHES) return;
    expect(await pinchStep(page, browser, step), 'the page itself does not zoom').toBe(true);
  };
}

/**
 * Follows a link and breaks it off, with a clock the test controls, so a slow machine changes nothing.
 * Every tick lasts 48 ms: three frames of 16 ms, or one slow frame. Returns heights after each frame.
 */
async function interrupted(page: Page, frame: number, act: (page: Page, tick: number) => Promise<void>) {
  await page.clock.install({ time: 0 });
  await toButter(page);
  await page.clock.pauseAt(600_000);
  const start = await boxes(page);
  const height = () => page.$eval('[data-id="0.0"]', (card) => card.getBoundingClientRect().height);
  const heights = [await height()];
  await link(page, 'Go to Eggs and melted butter').dispatchEvent('click');
  for (let tick = 0; tick < TICKS; tick++) {
    await act(page, tick);
    for (let time = 0; time < TICK; time += frame) {
      await page.clock.fastForward(frame);
      heights.push(await height());
    }
  }
  expect(await boxes(page), 'back where it started').toEqual(start);
  return heights;
}

const biggestStep = (heights: number[], frames = 1): number =>
  Math.max(...heights.slice(frames).map((height, i) => Math.abs(height - (heights[i] ?? NaN))));

for (const [name, act] of Object.entries(interruptions)) {
  test(`${name} carries on without a jump, also at slow frame rates`, async ({ browser }) => {
    // The clock belongs to a browser context, so each run needs its own.
    const run = async (frame: number): Promise<number[]> => {
      const context = await browser.newContext();
      const heights = await interrupted(await context.newPage(), frame, act);
      await context.close();
      return heights;
    };
    const [quick, slow] = await Promise.all([run(16), run(TICK)]);
    const full = quick[0] ?? 0;
    // The springs follow the same path at any frame rate, so 48 ms may bring no more movement at once
    // than the quick run makes in the same time.
    const expected = biggestStep(quick, TICK / 16);
    const [inQuick, inSlow, allowed] = [biggestStep(quick), biggestStep(slow), expected].map(Math.round);
    console.log(`${name}: at most ${inQuick} px in 16 ms, ${inSlow} px in one 48 ms frame (springs predict ${allowed} px)`);
    expect(full - Math.min(...quick), 'the cards really were moving').toBeGreaterThan(100);
    expect(biggestStep(quick)).toBeLessThan(full * 0.1);
    expect(biggestStep(slow)).toBeLessThan(expected * 1.1);
  });
}

test('pinching during a journey takes over', async ({ page }) => {
  // The test controls the clock, so the pinch always comes 48 ms after leaving, also on a slow machine.
  await page.clock.install({ time: 0 });
  await toButter(page);
  await page.clock.pauseAt(600_000);
  const start = await boxes(page);
  await link(page, 'Go to Eggs and melted butter').dispatchEvent('click');
  await page.clock.runFor(TICK);
  expect(await boxes(page), 'the cards have left').not.toEqual(start);
  await page.locator('#stage').dispatchEvent('wheel', { deltaY: 5, ctrlKey: true, clientX: 640, clientY: 400 });
  await page.clock.runFor(1500);
  await expect(page.locator('#trail')).toHaveText(/Ingredients$/);
  await expect(focused(page)).toHaveText('Butter');
  // Back at the start of the link, so there is nothing to return to.
  await expect(page.locator('#status')).not.toHaveText(/Escape returns/);
});

test('an arrow key during a journey keeps the way back', async ({ page }) => {
  // With the clock in the test's hands the key comes 48 ms after leaving, also on a slow machine.
  await page.clock.install({ time: 0 });
  await toButter(page);
  await page.clock.pauseAt(600_000);
  await link(page, 'Go to Eggs and melted butter').dispatchEvent('click');
  await page.clock.runFor(TICK);
  await press(page, 'ArrowDown');
  await page.clock.runFor(1500);
  await expect(page.locator('#trail')).toHaveText('Swedish pancakes');
  await press(page, 'Escape');
  await page.clock.runFor(1500);
  await expect(focused(page)).toHaveText('Butter');
});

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
