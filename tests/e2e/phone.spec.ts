import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('on a phone the galaxy fills the screen, and a tap opens one card with nothing over it', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await page.waitForTimeout(900);
  const page1 = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth, document.documentElement.scrollHeight - innerHeight]);
  expect(page1).toEqual([390, 390, 0]);
  const cards = await page.$$eval('.card[data-sky="card"]', (all) => all.map((card) => card.getBoundingClientRect().toJSON() as DOMRect));
  expect(cards).toHaveLength(28);
  expect(Math.max(...cards.map((c) => c.bottom)) - Math.min(...cards.map((c) => c.top)), 'the height they use').toBeGreaterThan(450);
  for (const { left, right } of cards) expect(left >= 0 && right <= 390).toBe(true);

  const movie = page.locator('.card[data-id="0.8"]');
  await movie.tap();
  await page.waitForTimeout(100);
  // Interrupted once: another card, before the first is open.
  await page.locator('.card[data-id="0.3"]').tap();
  await page.waitForTimeout(1200);
  const open = page.locator('.card[data-narrow="true"]');
  await expect(open).toHaveCount(1);
  const covered = await open.evaluate((card) => {
    const { x, y, width, height } = card.getBoundingClientRect();
    return [0.1, 0.5, 0.9].every((part) => card.contains(document.elementFromPoint(x + width * part, y + height * part)));
  });
  expect(covered).toBe(true);
});
