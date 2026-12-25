import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const topics = readdirSync('content').map((file) => file.replace('.json', ''));

for (const [width, height] of [[1280, 800], [1000, 640], [390, 800]] as const) {
  test(`the galaxy says what the topic is, clear of every card, at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const topic of topics) {
      await page.goto(`/?topic=${topic}`);
      await page.waitForTimeout(700);
      const heading = page.locator('#heading');
      await expect(heading).toBeVisible();
      const hidden = await heading.evaluate((element) => {
        // The words themselves, not the empty rest of their lines.
        const range = document.createRange();
        range.selectNodeContents(element);
        const words = [...range.getClientRects()].filter(({ width }) => width > 0);
        const texts = [...element.querySelectorAll('h1, p')].map((part) => {
          const inner = document.createRange();
          inner.selectNodeContents(part);
          return inner.getBoundingClientRect();
        });
        const out = words.length === 0 || texts.some(({ left, right }) => left < 0 || right > innerWidth);
        const over = [...document.querySelectorAll('.card[data-sky="card"], .card[data-sky="dot"]')]
          .map((card) => card.getBoundingClientRect())
          .filter((card) => texts.some((text) => card.left < text.right && text.left < card.right && card.top < text.bottom && text.top < card.bottom));
        return { out, over: over.length };
      });
      expect(hidden, topic).toEqual({ out: false, over: 0 });
    }
  });
}

test('the heading leaves as you zoom in, comes back on the way out, and is only in the galaxy', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(700);
  const strengths = await page.evaluate(async () => {
    const heading = document.getElementById('heading') as HTMLElement;
    const seen: number[] = [];
    const press = (key: string): boolean => window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    press('ArrowDown');
    press('Enter');
    for (let i = 0; i < 50; i++) {
      // Turned back halfway, once.
      if (i === 4) press('Escape');
      await new Promise(requestAnimationFrame);
      seen.push(Number(heading.style.opacity));
    }
    return seen;
  });
  expect(Math.min(...strengths), 'it was leaving').toBeLessThan(1);
  expect(strengths.at(-1), 'and came back').toBe(1);
  for (const name of ['Timeline', 'List']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#heading')).toBeHidden();
  }
});
