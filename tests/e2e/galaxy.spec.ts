import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const topics = readdirSync('content').map((file) => file.replace('.json', ''));
const rest = (page: Page) => page.waitForTimeout(900);
const open = async (page: Page, topic = 'one-second'): Promise<void> => {
  await page.goto(`/?topic=${topic}&view=galaxy`);
  await rest(page);
};
const card = (page: Page, title: string) =>
  page.locator('.card[data-sky="card"]', { has: page.getByText(title, { exact: true }) });
const place = async (page: Page, title: string) => {
  const box = await card(page, title).boundingBox();
  if (!box) throw new Error(`${title} is not in the galaxy`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};
const here = (page: Page) => page.locator('#trail [aria-current]');

/** Everything on screen, rounded, to compare two moments. */
const picture = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [(element as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

/** Waits until no card has moved at all for ten frames. A slow computer takes longer to unfold the galaxy. */
const still = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const places = (): string =>
      [...document.querySelectorAll('.card')].map((card) => Object.values(card.getBoundingClientRect().toJSON() as object).join()).join(' ');
    for (let [before, same] = ['', 0]; same < 10; ) {
      await new Promise(requestAnimationFrame);
      const now = places();
      same = now === before ? same + 1 : 0;
      before = now;
    }
  });

/** Pinches at a point, one event a frame, the way Chrome reports it. */
const pinch = (page: Page, at: { x: number; y: number }, delta: number, times: number) =>
  page.evaluate(
    async ([x, y, deltaY, count]) => {
      for (let i = 0; i < count; i++) {
        const target = document.elementFromPoint(x, y) ?? document.body;
        target.dispatchEvent(
          new WheelEvent('wheel', { deltaY, ctrlKey: true, bubbles: true, cancelable: true, clientX: x, clientY: y }),
        );
        await new Promise(requestAnimationFrame);
      }
    },
    [at.x, at.y, delta, times] as const,
  );

for (const topic of topics) {
  for (const [width, height] of [[1280, 800], [1440, 900], [1000, 640]] as const) {
    test(`phase 3, readable: ${topic} shows whole titles that do not overlap at ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, topic);
      await still(page);
      const problems = await page.$$eval('.card[data-sky="card"]', (cards) => {
        const boxes = cards.map((element) => ({ name: element.querySelector('.card-title')?.textContent, box: element.getBoundingClientRect(), element }));
        return boxes.flatMap(({ name, box, element }, index) => [
          ...(box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight ? [`${name} leaves the window`] : []),
          ...[...element.querySelectorAll('.card-title, .card-label')]
            .filter((text) => text.scrollWidth > text.clientWidth + 1 || text.getBoundingClientRect().right > box.right + 0.5 || text.getBoundingClientRect().left < box.left)
            .map((text) => `${text.textContent} is cut off`),
          ...boxes
            .slice(index + 1)
            .filter((other) => box.left < other.box.right && other.box.left < box.right && box.top < other.box.bottom && other.box.top < box.bottom)
            .map((other) => `${name} overlaps ${other.name}`),
        ]);
      });
      expect(problems).toEqual([]);
      const first = await picture(page);
      await page.reload();
      await rest(page);
      await still(page);
      expect(await picture(page), 'the same every time').toEqual(first);
    });
  }
}

test('phase 3, one zoom: a pinch goes from the whole galaxy to furthest inside a card, and back out', async ({ page }) => {
  await open(page);
  const start = await picture(page);
  const at = await place(page, 'Wingbeat');
  await page.mouse.move(at.x, at.y);
  await pinch(page, at, -6, 70);
  await rest(page);
  await expect(page.locator('#trail')).toContainText(/One second.*Wingbeat.*(Downstroke|Upstroke|The hum)/);
  await pinch(page, at, 6, 90);
  await rest(page);
  await expect(here(page)).toHaveText('One second');
  // The card you came out of keeps the focus, and all the others are where they were.
  expect(await picture(page)).toEqual(start);
});

test('phase 3, one zoom: nothing jumps on the way in, or when it turns back halfway', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?topic=one-second&view=galaxy');
  await page.clock.runFor(1000);
  const { x, y } = await place(page, 'Wingbeat');
  await page.mouse.move(x, y);
  await page.clock.runFor(1000);
  await page.clock.pauseAt(Date.now() + 60_000);
  const boxOf = () =>
    page.evaluate(() => {
      const element = document.querySelector('.card[data-id="0.2"]') as HTMLElement;
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height];
    });
  const step = async (deltaY: number): Promise<number> => {
    const before = await boxOf();
    if (deltaY !== 0) {
      await page.evaluate(
        ([deltaY, x, y]) =>
          document.getElementById('stage')?.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, bubbles: true, cancelable: true, clientX: x, clientY: y })),
        [deltaY, x, y] as const,
      );
    }
    await page.clock.runFor(16);
    const after = await boxOf();
    return Math.max(...after.map((value, index) => Math.abs(value - (before[index] ?? NaN))));
  };
  const moves: number[] = [];
  for (let i = 0; i < 22; i++) moves.push(await step(-4));
  const [, , widest = 0] = await boxOf();
  expect(widest, 'the card really was growing').toBeGreaterThan(300);
  for (let i = 0; i < 22; i++) moves.push(await step(4));
  // A frame at this speed moves the largest side by far less than the whole way.
  expect(Math.max(...moves)).toBeLessThan(70);
});

test('phase 3, one zoom: what is under the pointer stays there', async ({ page }) => {
  await open(page);
  const at = await place(page, 'Blink');
  await page.mouse.move(at.x, at.y);
  // Not so far that the card starts to grow, because then it is drawn to the middle on purpose.
  await pinch(page, at, -4, 6);
  await rest(page);
  const after = await place(page, 'Blink');
  expect(Math.hypot(after.x - at.x, after.y - at.y)).toBeLessThan(6);
  await expect(here(page)).toHaveText('One second');
});

test('dragging moves the galaxy with the hand and opens nothing', async ({ page }) => {
  await open(page);
  const middle = { x: 640, y: 400 };
  await page.mouse.move(middle.x, middle.y);
  await pinch(page, middle, -4, 6);
  await rest(page);
  const near = await page.locator('.card[data-focus="true"] .card-title').textContent();
  const before = await place(page, near ?? '');
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 40, before.y + 25, { steps: 5 });
  await page.mouse.up();
  await rest(page);
  const after = await place(page, near ?? '');
  expect(Math.round(after.x - before.x)).toBe(40);
  expect(Math.round(after.y - before.y)).toBe(25);
  await expect(here(page)).toHaveText('One second');
});

test('phase 3, reachable: a click or the keys go into a card, and Escape comes back out', async ({ page }) => {
  await open(page);
  const start = await picture(page);
  await card(page, 'Camera flash').click();
  await rest(page);
  await expect(here(page)).toHaveText('Camera flash');
  await page.keyboard.press('Escape');
  await rest(page);
  await expect(here(page)).toHaveText('One second');
  expect(await picture(page)).toEqual(start);
  // The first arrow opens the card you came from, the next one the closest card in its direction.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(here(page)).toHaveText('Camera flash');
});

test('a click between the cards opens nothing', async ({ page }) => {
  await open(page);
  const empty = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.card[data-sky="card"], .card[data-sky="dot"]')].map((e) => e.getBoundingClientRect());
    for (let y = 90; y < innerHeight - 90; y += 15) {
      for (let x = 60; x < innerWidth - 60; x += 15) {
        if (boxes.every((b) => x < b.left - 30 || x > b.right + 30 || y < b.top - 30 || y > b.bottom + 30)) return { x, y };
      }
    }
    return undefined;
  });
  if (!empty) throw new Error('The galaxy has no empty spot');
  await page.mouse.click(empty.x, empty.y);
  await rest(page);
  await expect(here(page)).toHaveText('One second');
});

test('the cards glide between galaxy and list, also when switched back halfway', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await rest(page);
  const list = await picture(page);
  await page.getByRole('button', { name: 'Galaxy' }).click();
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: 'List' }).click();
  await rest(page);
  expect(await picture(page)).toEqual(list);
  await page.getByRole('button', { name: 'Galaxy' }).click();
  await rest(page);
  await expect(card(page, 'Heartbeat')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.card[data-focus="true"]')).toHaveCount(1);
});

test('the galaxy is the first screen, and another topic opens in the view you are using', async ({ page }) => {
  await page.goto('/');
  await rest(page);
  await expect(page.getByRole('button', { name: 'Galaxy' })).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Good Will Hunting')).toBeVisible();
  await page.locator('#topic').selectOption('swedish-pancakes');
  await expect(here(page)).toHaveText('Swedish pancakes');
  await expect(page.getByRole('button', { name: 'Galaxy' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'List' }).click();
  await page.locator('#topic').selectOption('one-second');
  await expect(here(page)).toHaveText('One second');
  await expect(page.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
});

test.describe('criterion 1 of phase 3: at least 95% of frames take 20 ms or less in the galaxy', () => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  for (const topic of ['one-second', 'this-engine']) {
    test(topic, async ({ page }, info) => {
      await open(page, topic);
      const id = await page.locator('.card[data-sky="card"]').nth(1).getAttribute('data-id');
      const box = await page.locator(`.card[data-id="${id}"]`).boundingBox();
      if (!box) throw new Error('No card');
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(at.x, at.y);
      const recording = page.evaluate(
        (id) =>
          new Promise<{ frames: number[]; sizes: number }>((resolve) => {
            const watched = document.querySelector(`.card[data-id="${id}"]`) as HTMLElement;
            const frames: number[] = [];
            const sizes = new Set<number>();
            const start = performance.now();
            let last = start;
            const watch = (now: number): void => {
              frames.push(now - last);
              last = now;
              sizes.add(Math.round(watched.getBoundingClientRect().width));
              if (now - start < 5000) requestAnimationFrame(watch);
              else resolve({ frames: frames.slice(1), sizes: sizes.size });
            };
            requestAnimationFrame(watch);
          }),
        id,
      );
      for (let round = 0; round < 3; round++) {
        await pinch(page, at, -4, 40);
        await pinch(page, at, 4, 45);
      }
      const { frames, sizes } = await recording;
      frames.sort((a, b) => a - b);
      const quick = frames.filter((ms) => ms <= 20).length / frames.length;
      const part = (share: number) => (frames[Math.floor(frames.length * share)] ?? 0).toFixed(1);
      const result = `${topic}: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, median ${part(0.5)}, p95 ${part(0.95)}, worst ${part(0.9999)}`;
      info.annotations.push({ type: 'frames', description: result });
      console.log(result);
      expect(sizes, 'the card really was zooming').toBeGreaterThan(40);
      expect(quick).toBeGreaterThanOrEqual(0.95);
    });
  }
});
