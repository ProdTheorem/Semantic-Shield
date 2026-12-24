import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Reduced motion makes every move instant, so this can visit every card quickly.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const topics = readdirSync('content').map((file) => file.replace('.json', ''));

const nextFrames = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
  });

/** Visible text that is cut off by its own card on any side, titles and numbers included. */
const cutOff = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.flatMap((card) => {
      const edge = card.getBoundingClientRect();
      if (edge.height <= 1) return [];
      return [...card.querySelectorAll('.card-title, .card-label, .card-summary, .card-detail, .card-figure, .card-spark, .card-links, .card-measure, .card-source')]
        .filter((text) => getComputedStyle(text).opacity === '1')
        .filter((text) => getComputedStyle(text.closest('.card-facts') ?? text).opacity === '1')
        .filter((text) => {
          const { top, right, bottom, left } = text.getBoundingClientRect();
          return (
            bottom > edge.bottom + 0.5 || top < edge.top - 0.5 || right > edge.right + 0.5 || left < edge.left - 0.5
          );
        })
        .map((text) => text.textContent);
    }),
  );

for (const topic of topics) {
  // The last one is a 1280 x 800 window with the browser zoomed to 200%.
  for (const [width, height] of [[1280, 700], [1280, 800], [1280, 1000], [1280, 430], [640, 400]] as const) {
    test(`every card in ${topic} can be reached and read at ${width} x ${height} px`, async ({ page }) => {
      // It visits every card, so a large topic needs longer than the usual 30 s.
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await page.goto(`/?topic=${topic}&view=list`);
      const ids = await page.$$eval('.card', (all) => all.map((card) => (card as HTMLElement).dataset.id ?? ''));
      const problems: string[] = [];
      const seen: string[] = [];

      const press = async (key: string, place: string): Promise<void> => {
        await page.keyboard.press(key);
        await nextFrames(page);
        for (const text of await cutOff(page)) problems.push(`${place}: ${text}`);
        const width = await page.evaluate(() => document.getElementById('app')?.scrollWidth ?? Infinity);
        if (width > 800) problems.push(`${place}: the page is stretched to ${width} px`);
      };
      const visit = async (id: string): Promise<void> => {
        for (const child of ids.filter((other) => other.replace(/\.\d+$/, '') === id && other !== id)) {
          await press('ArrowDown', child);
          expect(await page.locator('[data-focus="true"]').getAttribute('data-id')).toBe(child);
          await expect(page.locator(`[data-id="${child}"]`)).toHaveAttribute('data-shown', 'true');
          seen.push(child);
          await press('Enter', `inside ${child}`);
          await visit(child);
          await press('Escape', `back from ${child}`);
        }
      };
      await visit('0');
      expect(seen).toHaveLength(ids.length - 1);
      expect(problems).toEqual([]);
    });
  }
}
