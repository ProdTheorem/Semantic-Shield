import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Sends pinches the way Chrome reports them: wheel events with Ctrl held. */
async function pinch(page: Page, delta: number, times: number): Promise<void> {
  await page.evaluate(
    async ([deltaY, count]) => {
      const stage = document.getElementById('stage') as HTMLElement;
      const { left, top, width, height } = stage.getBoundingClientRect();
      for (let i = 0; i < count; i++) {
        stage.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            clientX: left + width / 2,
            clientY: top + height / 2,
          }),
        );
        await new Promise(requestAnimationFrame);
      }
    },
    [delta, times] as const,
  );
}

const atRest = (page: Page) => page.waitForTimeout(900);

const boxes = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [(card as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

/** Visible text that sticks out below its own card. */
const cutOff = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.flatMap((card) => {
      const bottom = card.getBoundingClientRect().bottom;
      return [...card.querySelectorAll('.card-summary, .card-detail')]
        .filter((text) => getComputedStyle(text).opacity === '1')
        .filter((text) => text.getBoundingClientRect().bottom > bottom + 0.5)
        .map((text) => text.textContent);
    }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await page.mouse.move(640, 400);
  await atRest(page);
  await expect(page.locator('[data-focus="true"]')).not.toHaveAttribute('data-id', '0');
});

async function expectSmooth(page: Page, info: TestInfo): Promise<void> {
  const recording = page.evaluate(
    () =>
      new Promise<{ frames: number[]; moved: number }>((resolve) => {
        const frames: number[] = [];
        const card = document.querySelector('[data-focus="true"]') as HTMLElement;
        const heights = new Set<number>();
        let last = performance.now();
        const start = last;
        const watch = (now: number): void => {
          frames.push(now - last);
          last = now;
          heights.add(Math.round(card.getBoundingClientRect().height));
          if (now - start < 4500) requestAnimationFrame(watch);
          else resolve({ frames: frames.slice(1), moved: heights.size });
        };
        requestAnimationFrame(watch);
      }),
  );
  for (let round = 0; round < 3; round++) {
    await pinch(page, -5, 45);
    await pinch(page, 5, 45);
  }
  const { frames, moved } = await recording;
  frames.sort((a, b) => a - b);
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  const at = (part: number) => (frames[Math.floor(frames.length * part)] ?? 0).toFixed(1);
  const result = `${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, median ${at(0.5)}, p95 ${at(0.95)}, worst ${at(0.9999)}`;
  info.annotations.push({ type: 'frames', description: result });
  console.log(result);
  expect(moved, 'the card really was zooming').toBeGreaterThan(50);
  expect(quick).toBeGreaterThanOrEqual(0.95);
}

test.describe('criterion 1: smooth, at least 95% of frames take 20 ms or less', () => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');

  test('as people see it', ({ page }, info) => expectSmooth(page, info));

  test('with the debug overlay on', async ({ page }, info) => {
    await page.locator('#debug').dispatchEvent('click');
    await expect(page.locator('#debug-overlay')).toBeVisible();
    await expectSmooth(page, info);
  });
});

test('criterion 2: reversing halfway carries on from where the cards are', async ({ page }) => {
  // The test controls the clock. In real time a slow machine draws fewer, larger steps, which look
  // like the jump this test is after.
  await page.clock.install({ time: 0 });
  await page.reload();
  await page.mouse.move(0, 0);
  await page.mouse.move(640, 400);
  await page.clock.runFor(900);
  await page.clock.pauseAt(600_000);
  await expect(page.locator('[data-focus="true"]')).not.toHaveAttribute('data-id', '0');
  const start = await boxes(page);
  const card = await page.locator('[data-focus="true"]').getAttribute('data-id');
  const height = () => page.$eval(`[data-id="${card}"]`, (element) => element.getBoundingClientRect().height);
  const heights = [await height()];
  const frame = async (): Promise<void> => {
    await page.clock.runFor(16);
    heights.push(await height());
  };
  // In and straight back out, one pinch step in every frame.
  for (const deltaY of [-8, 8]) {
    for (let i = 0; i < 8; i++) {
      await page.locator('#stage').dispatchEvent('wheel', { deltaY, ctrlKey: true, clientX: 640, clientY: 400 });
      await frame();
    }
  }
  while (heights.length < 150) await frame();
  const rise = Math.max(...heights) - (heights[0] ?? 0);
  const biggest = Math.max(...heights.slice(1).map((h, i) => Math.abs(h - (heights[i] ?? h))));
  expect(rise).toBeGreaterThan(40);
  expect(biggest).toBeLessThan(rise * 0.35);
  await page.clock.runFor(900);
  expect(await boxes(page)).toEqual(start);
});

test('criterion 3: every level reads clearly and nothing flickers at rest', async ({ page }) => {
  for (const key of ['', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'Escape', 'Escape']) {
    if (key) await page.keyboard.press(key);
    await atRest(page);
    expect(await cutOff(page), `after ${key || 'loading'}`).toEqual([]);
  }
  const changes = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        const observer = new MutationObserver((list) => (count += list.length));
        observer.observe(document.getElementById('stage') as HTMLElement, { attributes: true, subtree: true });
        setTimeout(() => resolve(count), 700);
      }),
  );
  expect(changes).toBe(0);
});

test('criterion 3: the focused title stays visible all the way in', async ({ page }) => {
  const hidden = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let missing = 0;
        let frames = 0;
        const stage = document.getElementById('stage') as HTMLElement;
        const watch = (): void => {
          const title = stage.querySelector('[data-focus="true"] .card-title') as HTMLElement;
          const text = title.getBoundingClientRect();
          const card = (title.closest('.card') as HTMLElement).getBoundingClientRect();
          const area = stage.getBoundingClientRect();
          const inside = text.top >= card.top && text.bottom <= card.bottom + 0.5;
          if (!inside || text.top < area.top - 0.5 || text.bottom > area.bottom) missing++;
          if (++frames < 180) requestAnimationFrame(watch);
          else resolve(missing);
        };
        watch();
      }),
  );
  await pinch(page, -5, 60);
  await pinch(page, 5, 60);
  expect(await hidden).toBe(0);
});

test('letting go partway settles on the nearest clear level', async ({ page }) => {
  await pinch(page, -10, 7);
  await atRest(page);
  await expect(page.locator('#trail')).toHaveText(/^One second {2}\/ {2}\w/);
  await pinch(page, -10, 3);
  await atRest(page);
  expect((await page.locator('#trail').textContent())?.split('/')).toHaveLength(2);
});
