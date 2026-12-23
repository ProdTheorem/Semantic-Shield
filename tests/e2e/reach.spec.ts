import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Reduced motion makes every move instant, so this can visit every card quickly.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const topics = readdirSync('content').map((file) => file.replace('.json', ''));

const nextFrames = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
  });

/** Visible text that is cut off by its own card, titles included. */
const cutOff = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.flatMap((card) => {
      const bottom = card.getBoundingClientRect().bottom;
      if (card.getBoundingClientRect().height <= 1) return [];
      return [...card.querySelectorAll('.card-title, .card-summary, .card-detail')]
        .filter((text) => getComputedStyle(text).opacity === '1')
        .filter((text) => text.getBoundingClientRect().bottom > bottom + 0.5)
        .map((text) => text.textContent);
    }),
  );

for (const topic of topics) {
  for (const height of [700, 800, 1000]) {
    test(`every card in ${topic} can be reached and read at ${height} px`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height });
      await page.goto(`/?topic=${topic}`);
      const ids = await page.$$eval('.card', (all) => all.map((card) => (card as HTMLElement).dataset.id ?? ''));
      const problems: string[] = [];
      const seen: string[] = [];

      const press = async (key: string, place: string): Promise<void> => {
        await page.keyboard.press(key);
        await nextFrames(page);
        for (const text of await cutOff(page)) problems.push(`${place}: ${text}`);
      };
      const visit = async (id: string): Promise<void> => {
        for (const child of ids.filter((other) => other.replace(/\.\d+$/, '') === id && other !== id)) {
          await press('ArrowDown', child);
          expect(await page.locator('[data-focus="true"]').getAttribute('data-id')).toBe(child);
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
