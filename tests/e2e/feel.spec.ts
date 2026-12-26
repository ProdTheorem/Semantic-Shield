import { expect, test, type Page } from '@playwright/test';

const rest = (page: Page) => page.waitForTimeout(900);
const open = async (page: Page): Promise<void> => {
  await page.goto('/?topic=movies-and-books');
  await rest(page);
};
const hover = async (page: Page, id: string): Promise<void> => {
  const box = await page.locator(`.card[data-id="${id}"]`).boundingBox();
  if (!box) throw new Error(`Card ${id} is not there`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
};
/** A computer this many times slower, as GitHub's is. */
const slowDown = async (page: Page, rate: number): Promise<void> => {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate });
};
/** The heights of these cards on every frame, for this long. */
const heights = (page: Page, ids: string[], ms: number): Promise<number[][]> =>
  page.evaluate(
    async ({ ids, ms }) => {
      const cards = ids.map((id) => document.querySelector(`.card[data-id="${id}"]`));
      const frames: number[][] = [];
      for (const end = performance.now() + ms; performance.now() < end; ) {
        await new Promise(requestAnimationFrame);
        frames.push(cards.map((card) => card?.getBoundingClientRect().height ?? 0));
      }
      return frames;
    },
    { ids, ms },
  );

test('a linked card opens after the one under the pointer, also when the pointer moved on halfway', async ({ page }) => {
  await open(page);
  // Good Will Hunting and A People's History.
  await hover(page, '0.0');
  const frames = await heights(page, ['0.0', '0.12'], 1100);
  const [closedMain = 0, closedBook = 0] = frames[0] ?? [];
  const main = frames.findIndex(([height = 0]) => height > closedMain + 10);
  const book = frames.findIndex(([, height = 0]) => height > closedBook + 10);
  expect(main).toBeGreaterThanOrEqual(0);
  expect(book, 'the light has to get there first').toBeGreaterThan(main);
  expect(frames.at(-1)?.[1]).toBeGreaterThan(closedBook + 40);

  await hover(page, '0.8');
  await page.waitForTimeout(150);
  await page.mouse.move(5, 500);
  await rest(page);
  const after = (await heights(page, ['0.0', '0.8', '0.12'], 50)).at(-1);
  for (const height of after ?? []) expect(height).toBeLessThan(40);
});

// GitHub's computer is slow already, and would need more than the time a test has.
for (const rate of [1, process.env.CI ? 6 : 20]) test(`zooming out, the lines to the names stay on their card while they fade, ${rate} times slower`, async ({ page }) => {
  await open(page);
  await slowDown(page, rate);
  await hover(page, '0.8');
  await page.mouse.down();
  await page.mouse.up();
  await rest(page);
  const loose = await page.evaluate(async () => {
    const card = document.querySelector('.card[data-id="0.8"]');
    const lines = [...document.querySelectorAll<SVGPathElement>('.link-line:not([marker-end])')];
    let [worst, seen] = [0, 0];
    // As soon as the lines are there, also halfway in, and watching from the first frame.
    while (!lines.some((line) => Number(getComputedStyle(line).opacity) > 0.5)) await new Promise(requestAnimationFrame);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame);
      for (const line of lines) {
        const start = /^M ([\d.-]+)/.exec(line.getAttribute('d') ?? '')?.[1];
        if (Number(getComputedStyle(line).opacity) < 0.05 || start === undefined || !card) continue;
        seen++;
        const stage = document.querySelector('#stage')?.getBoundingClientRect().left ?? 0;
        // Inside a movie the lines start at the frame in its middle, which is 104 px wide.
        const { left, right } = card.getBoundingClientRect();
        worst = Math.max(worst, Math.abs(Number(start) + stage - (left + right) / 2) - 52);
      }
    }
    return { worst, seen };
  });
  expect(loose.seen).toBeGreaterThan(0);
  expect(loose.worst).toBeLessThan(2);
});

test('the text above the list comes up bit by bit while the rows arrive', async ({ page }) => {
  await open(page);
  const seen = await page.evaluate(async () => {
    const press = (name: string): void => document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
    const body = document.querySelector('.card[data-id="0"] > .card-body');
    press('List');
    const shown: number[] = [];
    for (let i = 0; i < 70; i++) {
      // Interrupted once, on the way.
      if (i === 12) press('Galaxy');
      if (i === 16) press('List');
      await new Promise(requestAnimationFrame);
      const style = body && getComputedStyle(body);
      shown.push(style && body.getClientRects().length > 0 ? Number(style.opacity) : 0);
    }
    return shown;
  });
  expect(seen.at(-1)).toBe(1);
  expect(seen.filter((opacity) => opacity > 0.05 && opacity < 0.95).length, 'frames in between').toBeGreaterThan(2);
});

for (const rate of [1, 6]) test(`the galaxy unfolds from the middle, and a card can be opened on the way, ${rate} times slower`, async ({ page }) => {
  await slowDown(page, rate);
  await page.addInitScript(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = (): void => {
      const card = document.querySelector('.card[data-id="0.8"]');
      if (card) seen.push(Number(getComputedStyle(card).opacity));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/?topic=movies-and-books');
  await hover(page, '0.8');
  await page.waitForTimeout(1500 * Math.sqrt(rate));
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(seen.filter((opacity) => opacity > 0.05 && opacity < 0.95).length, 'frames in between').toBeGreaterThan(2);
  // It only ever comes up.
  for (const [i, opacity] of seen.entries()) expect(opacity).toBeGreaterThanOrEqual((seen[i - 1] ?? 0) - 0.01);
  expect(seen.at(-1)).toBe(1);
  await expect(page.locator('.card[data-narrow="true"]').first()).toBeVisible();
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the galaxy is simply there', async ({ page }) => {
    await page.goto('/?topic=movies-and-books');
    const opacities = await page.$$eval('.card[data-sky="card"]', (cards) => cards.map((card) => getComputedStyle(card).opacity));
    expect(opacities).toHaveLength(28);
    expect(new Set(opacities)).toEqual(new Set(['1']));
  });
});

test('moving through the list, the text of a card opened before does not blink', async ({ page }) => {
  await open(page);
  await hover(page, '0.0');
  await rest(page);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await rest(page);
  const faintest = await page.evaluate(async () => {
    const body = document.querySelector('.card[data-id="0.0"] .card-body');
    let least = 1;
    for (let i = 0; i < 40; i++) {
      if (i % 10 === 0) window.dispatchEvent(new KeyboardEvent('keydown', { key: i % 20 === 0 ? 'ArrowDown' : 'ArrowUp', bubbles: true }));
      await new Promise(requestAnimationFrame);
      if (body) least = Math.min(least, Number(getComputedStyle(body).opacity));
    }
    return least;
  });
  expect(faintest).toBe(1);
});
