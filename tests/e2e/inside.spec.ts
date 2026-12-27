import { expect, test, type Page } from '@playwright/test';

const rest = (page: Page) => page.waitForTimeout(900);
const JOJO = '.card[data-id="0.8"]';
const shown = '.link-tags[data-shown="true"]';
const open = async (page: Page, width: number, height: number, view = 'galaxy'): Promise<void> => {
  await page.setViewportSize({ width, height });
  await page.goto(`/?topic=movies-and-books&view=${view}`);
  await rest(page);
};
const enter = async (page: Page): Promise<void> => {
  const box = await page.locator(JOJO).boundingBox();
  if (!box) throw new Error('Jojo Rabbit is not there');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

for (const [width, height] of [[1280, 800], [1440, 900], [1000, 700]] as const) {
  test(`inside a movie its books lie around the middle, clear of the text and each other, at ${width} x ${height}`, async ({ page }) => {
    await open(page, width, height);
    await enter(page);
    await rest(page);
    const { card, text, hub, names, figure } = await page.evaluate(
      ([jojo, tags]) => {
        const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().toJSON() as DOMRect;
        return {
          card: box(jojo),
          text: box(`${jojo} .card-detail`),
          hub: box(`${tags} .link-hub`),
          names: [...document.querySelectorAll(`${tags} .link`)].map((name) => name.getBoundingClientRect().toJSON() as DOMRect),
          figure: getComputedStyle(document.querySelector(`${jojo} .card-figure`) as Element).visibility,
        };
      },
      [JOJO, shown] as const,
    );
    expect(names).toHaveLength(6);
    expect(names.filter(({ right }) => right < hub.left)).toHaveLength(3);
    expect(names.filter(({ left }) => left > hub.right)).toHaveLength(3);
    for (const [i, name] of names.entries()) {
      expect(name.top).toBeGreaterThan(text.bottom);
      expect(name.bottom).toBeLessThan(Math.min(card.bottom, height));
      expect(name.left).toBeGreaterThan(card.left);
      expect(name.right).toBeLessThan(card.right);
      for (const other of names.slice(i + 1)) {
        expect(name.left < other.right && other.left < name.right && name.top < other.bottom && other.top < name.bottom).toBe(false);
      }
    }
    // The year is in the middle now, and not in the text as well.
    expect(figure).toBe('hidden');
  });
}

test('going in, turning back halfway and following a book, the names never leave their card', async ({ page }) => {
  await open(page, 1280, 800);
  await enter(page);
  const watch = (keys: Record<number, string>, frames: number) =>
    page.evaluate(
      async ({ keys, frames, jojo }) => {
        const card = document.querySelector(jojo) as Element;
        let [outside, seen] = [0, 0];
        for (let i = 0; i < frames; i++) {
          const key = keys[i];
          if (key === 'follow') document.querySelector<HTMLElement>('.link-tags[data-shown="true"] .link')?.click();
          else if (key) window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
          await new Promise(requestAnimationFrame);
          const inside = card.getBoundingClientRect();
          for (const tags of document.querySelectorAll('.link-tags[data-around="true"]')) {
            if (tags.querySelectorAll('.link').length !== 6 || Number(getComputedStyle(tags).opacity) < 0.05) continue;
            seen++;
            for (const name of tags.querySelectorAll('.link')) {
              const box = name.getBoundingClientRect();
              outside = Math.max(outside, inside.left - box.left, box.right - inside.right, inside.top - box.top, box.bottom - inside.bottom);
            }
          }
        }
        return { outside, seen };
      },
      { keys, frames, jojo: JOJO },
    );
  // Back out before it has arrived, in again, and on to the first book.
  const seen = await watch({ 24: 'Escape', 34: 'Enter', 100: 'follow' }, 160);
  expect(seen.seen).toBeGreaterThan(20);
  expect(seen.outside).toBeLessThanOrEqual(0);
  await rest(page);
  await expect(page.locator('#trail [aria-current]')).toHaveText('Caging Skies');
});

test('from the list, the names are gone before they come up inside the card', async ({ page }) => {
  await open(page, 1280, 800, 'list');
  await page.keyboard.press('ArrowDown');
  await rest(page);
  await expect(page.locator(shown)).not.toHaveAttribute('data-around', 'true');
  const turns = await page.evaluate(async () => {
    const tags = document.querySelector('.link-tags[data-shown="true"]') as HTMLElement;
    const seen: number[] = [];
    // Read at the moment they change places. A frame earlier says nothing on a slow computer.
    let last = tags.dataset.around;
    const watch = new MutationObserver(() => {
      // Measuring whether they fit lays them both ways and back, before anything is drawn.
      if (tags.dataset.around !== last) seen.push(Number(getComputedStyle(tags).opacity));
      last = tags.dataset.around;
    });
    watch.observe(tags, { attributeFilter: ['data-around'] });
    const until = async (around: string): Promise<void> => {
      for (let i = 0; i < 600 && tags.dataset.around !== around; i++) await new Promise(requestAnimationFrame);
    };
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await until('true');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await until('false');
    watch.disconnect();
    return seen;
  });
  expect(turns, 'they change places once each way').toHaveLength(2);
  expect(Math.max(...turns)).toBeLessThan(0.1);
  await rest(page);
  await expect(page.locator(shown)).toHaveAttribute('data-around', 'false');
});

test('pointing at a book brings out its line, and Tab goes through all of them', async ({ page }) => {
  await open(page, 1280, 800);
  await enter(page);
  await rest(page);
  const names = page.locator(`${shown} .link`);
  // Not `hover`: when that has to wait for a slow computer, it also moves the place where Tab starts.
  const book = await names.nth(4).boundingBox();
  if (!book) throw new Error('The fifth book is not there');
  await page.mouse.move(book.x + book.width / 2, book.y + book.height / 2);
  await expect(page.locator('.link-line[data-lit="true"]')).toHaveCount(1);
  await page.mouse.move(5, 5);
  await expect(page.locator('.link-line[data-lit="true"]')).toHaveCount(0);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    await expect(names.nth(i)).toBeFocused();
  }
});

test('in a window too low for it, the names stay beside the card and the year in it', async ({ page }) => {
  await open(page, 1280, 420);
  await enter(page);
  await rest(page);
  await expect(page.locator(shown)).toHaveAttribute('data-around', 'false');
  await expect(page.locator(`${JOJO} .card-figure`)).toBeVisible();
});

test('in every palette a book has another colour than a movie, and both are easy to read', async ({ page }) => {
  await open(page, 1280, 800);
  for (const palette of ['amber', 'infrared', 'bone']) {
    const { movie, book, contrasts } = await page.evaluate((palette) => {
      document.documentElement.dataset.palette = palette;
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      /** What a colour comes out as on the screen, however it is written. */
      const rgb = (colour: string): number[] => {
        pen.fillStyle = colour;
        pen.fillRect(0, 0, 1, 1);
        return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const light = (colour: string): number => {
        const [r = 0, g = 0, b = 0] = rgb(colour).map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const probe = document.createElement('i');
      const look = (kind: string) => {
        document.querySelector(`.card[data-kind="${kind}"]`)?.append(probe);
        const colour = (name: string): string => {
          probe.style.color = `var(${name})`;
          return getComputedStyle(probe).color;
        };
        const contrast = (text: string, behind: string): number => {
          const [a, b] = [light(colour(text)), light(colour(behind))];
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        };
        return { colour: colour('--accent'), contrasts: ['--accent', '--text', '--text-dim'].map((text) => contrast(text, '--surface-active')) };
      };
      const [movie, book] = [look('movie'), look('book')];
      probe.remove();
      return { movie: movie.colour, book: book.colour, contrasts: [...movie.contrasts, ...book.contrasts] };
    }, palette);
    expect(book, palette).not.toBe(movie);
    for (const contrast of contrasts) expect(contrast, palette).toBeGreaterThanOrEqual(4.5);
  }
});
