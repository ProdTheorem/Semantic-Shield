import { expect, test, type Page } from '@playwright/test';

const rest = (page: Page) => page.waitForTimeout(1000);
const start = async (page: Page, topic = 'one-second'): Promise<void> => {
  await page.goto(`/?topic=${topic}&view=galaxy`);
  await rest(page);
};
const here = (page: Page) => page.locator('#trail [aria-current]');

interface Seen { id: string; left: number; top: number; right: number; bottom: number }
/** Every titled card in the galaxy, the largest first. */
const cards = (page: Page): Promise<Seen[]> =>
  page.$$eval('.card[data-sky="card"]', (all) =>
    all
      .map((element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        // To a tenth of a pixel. What a spring leaves behind is far smaller than that.
        const [l = 0, t = 0, r = 0, b = 0] = [left, top, right, bottom].map((side) => Math.round(side * 10) / 10);
        return { id: (element as HTMLElement).dataset.id ?? '', left: l, top: t, right: r, bottom: b };
      })
      .sort((a, b) => b.bottom - b.top - (a.bottom - a.top)),
  );
const HEAD = 40;
const tall = (all: Seen[]): Seen[] => all.filter((card) => card.bottom - card.top > HEAD);
const centre = async (page: Page, id: string) => {
  const box = await page.locator(`.card[data-id="${id}"]`).boundingBox();
  if (!box) throw new Error(`${id} is not on screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const pointAt = async (page: Page, id: string): Promise<void> => {
  const { x, y } = await centre(page, id);
  await page.mouse.move(x, y);
  await rest(page);
};

const overlaps = (open: Seen, all: Seen[]): string[] =>
  all
    .filter((other) => other.id !== open.id && other.left < open.right && open.left < other.right && other.top < open.bottom && open.top < other.bottom)
    .map((other) => `${other.id} covers ${open.id}`);

for (const topic of ['one-second', 'this-engine', 'the-general']) {
  test(`phase 3, readable: nothing covers an open card in ${topic}, and its text is whole`, async ({ page }) => {
    await start(page, topic);
    const mains = (await cards(page)).map(({ id }) => id);
    for (const id of mains) {
      await pointAt(page, id);
      const all = await cards(page);
      const [open] = all;
      if (!open) throw new Error('No cards');
      expect(open.id, 'the card pointed at is the largest').toBe(id);
      expect(tall([open])).toHaveLength(1);
      expect(overlaps(open, all)).toEqual([]);
      expect(open.left >= 0 && open.top >= 0 && open.right <= 1280 && open.bottom <= 800, `${id} is inside the window`).toBe(true);
      const cut = await page.locator(`.card[data-id="${id}"]`).evaluate((element) => {
        const { bottom, right } = element.getBoundingClientRect();
        return [...element.querySelectorAll('.card-title, .card-summary, .card-detail')]
          .filter((part) => {
            const box = part.getBoundingClientRect();
            return box.bottom > bottom + 1 || box.right > right + 1;
          })
          .map((part) => part.className);
      });
      expect(cut, `${id} shows its whole text`).toEqual([]);
      await page.mouse.move(640, 1);
      await rest(page);
    }
  });
}

test('leaving a card puts every card back where it was', async ({ page }) => {
  await start(page);
  const before = await cards(page);
  await pointAt(page, before[0]?.id ?? '');
  expect(tall(await cards(page)).length).toBeGreaterThan(0);
  await page.mouse.move(640, 1);
  await rest(page);
  expect(await cards(page)).toEqual(before);
});

test('passing quickly over a card does not open it', async ({ page }) => {
  await start(page);
  const [card] = await cards(page);
  const { x, y } = await centre(page, card?.id ?? '');
  await page.mouse.move(x, y);
  await page.mouse.move(640, 1);
  await rest(page);
  expect(tall(await cards(page))).toEqual([]);
});

test('phase 3, reachable: the arrow keys open cards and dots, Enter goes in, Escape closes', async ({ page }) => {
  await start(page);
  const seen = new Set<string>();
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowDown']) {
    await page.keyboard.press(key);
    await rest(page);
    const [open] = tall(await cards(page));
    if (open) seen.add(open.id);
  }
  expect([...seen].some((id) => id.split('.').length > 2), 'a dot opened too').toBe(true);
  const [open] = await cards(page);
  const title = await page.locator(`.card[data-id="${open?.id}"] .card-title`).textContent();
  await expect(page.locator('#status')).toContainText(title ?? '');
  const detail = await page.locator(`.card[data-id="${open?.id}"] .card-detail`).textContent();
  expect(detail, 'the card has text').toBeTruthy();
  await expect(page.locator('#status'), 'its text is read out too').toContainText((detail ?? '').replace(/\.$/, ''));
  await page.keyboard.press('Escape');
  await rest(page);
  expect(tall(await cards(page))).toEqual([]);
  await expect(here(page)).toHaveText('One second');
  await page.keyboard.press('ArrowDown');
  await rest(page);
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(here(page)).not.toHaveText('One second');
});

test('turning back on the way into a card leaves nothing open', async ({ page }) => {
  await start(page);
  const before = await cards(page);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(60);
  await page.keyboard.press('Escape');
  await rest(page);
  expect(await cards(page)).toEqual(before);
});

test('a drag that starts on a card does not open it', async ({ page }) => {
  await start(page);
  const { x, y } = await centre(page, (await cards(page))[0]?.id ?? '');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 10, { steps: 3 });
  await rest(page);
  expect(tall(await cards(page))).toEqual([]);
  await page.mouse.up();
});

test('open cards make room again when the window changes size', async ({ page }) => {
  await start(page);
  await page.keyboard.press('ArrowDown');
  await rest(page);
  await page.setViewportSize({ width: 1000, height: 640 });
  await rest(page);
  const all = await cards(page);
  for (const open of tall(all)) {
    expect(overlaps(open, all)).toEqual([]);
    expect(open.left >= 0 && open.top >= 0 && open.right <= 1000 && open.bottom <= 640, `${open.id} is inside the window`).toBe(true);
  }
  expect(tall(all).length).toBeGreaterThan(0);
});

test('a link to a main card arrives inside it, where the way back shows', async ({ page }) => {
  await start(page, 'this-engine');
  await page.getByText('main.ts', { exact: true }).first().click();
  await rest(page);
  await page.getByRole('button', { name: /^Go to layout\.ts/ }).click();
  await rest(page);
  await page.getByRole('button', { name: /^Linked from main\.ts/ }).click();
  await rest(page);
  await rest(page);
  await expect(here(page)).toHaveText('main.ts');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });
  test('an open card shows its whole text on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page);
    const id = (await cards(page))[0]?.id ?? '';
    const { x, y } = await centre(page, id);
    await page.touchscreen.tap(x, y);
    await rest(page);
    const room = await page.locator(`.card[data-id="${id}"]`).evaluate((element) => {
      const detail = element.querySelector('.card-detail') as HTMLElement;
      return { left: element.getBoundingClientRect().bottom - detail.getBoundingClientRect().bottom, seen: getComputedStyle(detail).opacity };
    });
    expect(room.seen).toBe('1');
    expect(room.left).toBeGreaterThan(0);
  });
  test('phase 3, reachable: the first tap opens a card and the second goes in', async ({ page }) => {
    await start(page);
    const id = (await cards(page))[0]?.id ?? '';
    const first = await centre(page, id);
    await page.touchscreen.tap(first.x, first.y);
    await rest(page);
    expect(tall(await cards(page)).map((card) => card.id)).toContain(id);
    await expect(here(page)).toHaveText('One second');
    const second = await centre(page, id);
    await page.touchscreen.tap(second.x, second.y);
    await rest(page);
    await expect(here(page)).not.toHaveText('One second');
  });
});

test.describe('criterion 1 of phase 3: at least 95% of frames take 20 ms or less while cards open', () => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  for (const topic of ['one-second', 'this-engine']) {
    test(topic, async ({ page }) => {
      await start(page, topic);
      const spots = await Promise.all((await cards(page)).map(({ id }) => centre(page, id)));
      const recording = page.evaluate(
        () =>
          new Promise<{ frames: number[]; tallest: number }>((resolve) => {
            const frames: number[] = [];
            let tallest = 0;
            const begin = performance.now();
            let last = begin;
            const watch = (now: number): void => {
              frames.push(now - last);
              last = now;
              for (const element of document.querySelectorAll<HTMLElement>('.card[data-sky="card"]')) tallest = Math.max(tallest, element.offsetHeight);
              if (now - begin < 5000) requestAnimationFrame(watch);
              else resolve({ frames: frames.slice(1), tallest });
            };
            requestAnimationFrame(watch);
          }),
      );
      for (let i = 0; i < 11; i++) {
        const { x, y } = spots[i % spots.length] ?? { x: 0, y: 0 };
        await page.mouse.move(x, y, { steps: 6 });
        await page.waitForTimeout(400);
      }
      const { frames, tallest } = await recording;
      frames.sort((a, b) => a - b);
      const quick = frames.filter((ms) => ms <= 20).length / frames.length;
      console.log(`${topic} opening: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${frames.at(-1)?.toFixed(1)}`);
      expect(tallest, 'cards really were opening').toBeGreaterThan(60);
      expect(quick).toBeGreaterThanOrEqual(0.95);
    });
  }
});

test('the cards linked to the one you point at say why, also when you move on halfway', async ({ page }) => {
  await start(page, 'movies-and-books');
  const why = (title: string) => page.locator('.card', { has: page.getByText(title, { exact: true }) }).last().locator('.card-why');
  /** Every half-open card whose text is cut off by its edge, or that shows its reason and its summary at once. */
  const faults = () =>
    page.$$eval('.card[data-narrow="true"][data-why="true"]:not([data-detail="0"])', (all) =>
      all.flatMap((element) => {
        const text = element.querySelector('.card-why') as HTMLElement;
        const summary = Number(getComputedStyle(element.querySelector('.card-summary') as Element).opacity);
        const name = element.querySelector('.card-title')?.textContent;
        return [
          ...(text.getBoundingClientRect().bottom > element.getBoundingClientRect().bottom + 1 ? [`${name} is cut off`] : []),
          ...(summary + Number(getComputedStyle(text).opacity) > 1.1 ? [`${name} says two things`] : []),
        ];
      }),
    );
  const at = async (title: string) => centre(page, (await page.locator('.card', { has: page.getByText(title, { exact: true }) }).first().getAttribute('data-id')) ?? '');

  const first = await at('Good Will Hunting');
  await page.mouse.move(first.x, first.y);
  await rest(page);
  await expect(why('Ordinary People')).toHaveText('Same feelingA therapist slowly gets through to a hurt young man');
  await expect(why('Ordinary People')).toBeVisible();
  expect(await faults()).toEqual([]);

  // On to another card that shares a book with the first, and look at every frame of the change.
  const second = await at('Dead Poets Society');
  await page.mouse.move(second.x, second.y);
  const seen: string[] = [];
  for (let i = 0; i < 40; i++) {
    seen.push(...(await faults()));
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await rest(page);
  await expect(why('Ordinary People')).toHaveText('Same feelingA young man breaks, and his family cannot talk about it');
  expect([...seen, ...(await faults())]).toEqual([]);
});

test('a card opens under a pointer that keeps moving slowly over it, and not under one that sweeps along it', async ({ page }) => {
  await start(page, 'movies-and-books');
  const id = '0.0';
  const { x, y } = await centre(page, id);
  const height = async () => (await page.locator(`.card[data-id="${id}"]`).boundingBox())?.height ?? 0;
  /** Sends the pointer along the card on the page's own clock, and returns when it has not stopped yet. */
  const glide = (from: number, to: number, ms: number) =>
    page.evaluate(
      async ({ from, to, ms, y }) => {
        const began = performance.now();
        for (let part = 0; part < 1; ) {
          part = Math.min(1, (performance.now() - began) / ms);
          const x = from + (to - from) * part;
          document.elementFromPoint(x, y)?.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
          await new Promise(requestAnimationFrame);
        }
      },
      { from, to, ms, y },
    );
  await glide(x - 170, x + 170, 180);
  await page.evaluate(() => document.getElementById('stage')?.dispatchEvent(new PointerEvent('pointerleave')));
  await rest(page);
  expect(await height(), 'a sweep opens nothing').toBeLessThan(HEAD);

  await glide(x - 60, x + 60, 900);
  expect(await height(), 'it is open before the pointer stops').toBeGreaterThan(HEAD);
});
