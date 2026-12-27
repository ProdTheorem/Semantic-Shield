import { expect, test, type Page } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** The lowest contrast (WCAG formula) between any visible text and the background behind it. */
const lowestContrast = (page: Page) =>
  page.evaluate(() => {
    const light = (colour: string): number => {
      const [r = 0, g = 0, b = 0] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
        const value = Number(part) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratios: number[] = [];
    const compare = (text: Element, behind: Element): void => {
      const a = light(getComputedStyle(text).color);
      const b = light(getComputedStyle(behind).backgroundColor);
      ratios.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
    };
    for (const card of document.querySelectorAll('.card[data-shown="true"]')) {
      for (const text of card.querySelectorAll('.card-head > *, .card-summary, .card-detail, .card-figure')) {
        compare(text, card);
      }
    }
    for (const text of document.querySelectorAll('#trail, summary, footer span')) compare(text, document.body);
    const topic = document.getElementById('topic');
    if (topic) compare(topic, topic);
    return Math.min(...ratios);
  });

test('amber is the default palette', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await expect(page.getByRole('radio', { name: 'Amber' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'amber');
});

for (const name of ['Amber', 'Infrared', 'Bone']) {
  test(`${name} can be chosen, is remembered and is readable`, async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    const swatch = page.getByRole('radio', { name });
    await swatch.click();
    await page.reload();
    await expect(swatch).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-palette', name.toLowerCase());
    for (const key of ['ArrowDown', 'Enter', 'ArrowDown', 'Enter']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(200);
      expect(await lowestContrast(page), `after ${key}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('arrow keys move between cards again after clicking a palette', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await page.getByRole('radio', { name: 'Bone' }).click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.card[data-focus="true"]')).not.toHaveAttribute('data-id', '0');
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'bone');
});
