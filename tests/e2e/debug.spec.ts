import { expect, test, type Page } from '@playwright/test';

const overlay = (page: Page) => page.locator('#debug-overlay');
const button = (page: Page) => page.getByRole('button', { name: 'Debug' });

/** Counts every drawing call on any canvas from the moment the page loads. */
const countDrawing = (page: Page) =>
  page.addInitScript(() => {
    const counter = window as unknown as { drawn: number };
    counter.drawn = 0;
    const pen = CanvasRenderingContext2D.prototype;
    for (const name of ['fillRect', 'fillText', 'stroke', 'clearRect'] as const) {
      const original = pen[name] as (...args: unknown[]) => void;
      Object.assign(pen, {
        [name](this: CanvasRenderingContext2D, ...args: unknown[]) {
          counter.drawn++;
          original.apply(this, args);
        },
      });
    }
  });
const drawn = (page: Page) => page.evaluate(() => (window as unknown as { drawn: number }).drawn);

test.beforeEach(async ({ page }) => {
  await countDrawing(page);
  await page.goto('/');
});

test('the key and the button both switch the debug overlay', async ({ page }) => {
  await expect(overlay(page)).toHaveCount(0);
  await page.keyboard.press('d');
  await expect(overlay(page)).toBeVisible();
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
  await button(page).click();
  await expect(overlay(page)).toHaveCount(0);
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
  await button(page).click();
  await expect(overlay(page)).toBeVisible();
  // The arrow keys still move between cards after using the button.
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-focus="true"]')).toHaveAttribute('data-id', '0.0');
});

test('nothing is drawn while the debug overlay is off', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  expect(await drawn(page)).toBe(0);

  await page.keyboard.press('d');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const whileOn = await drawn(page);
  expect(whileOn).toBeGreaterThan(0);

  await page.keyboard.press('d');
  await page.keyboard.press('Enter');
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.waitForTimeout(600);
  expect(await drawn(page)).toBe(whileOn);
});

for (const size of [{ width: 1280, height: 800 }, { width: 700, height: 600 }]) {
  test(`pointer input reaches the cards through the debug overlay at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.keyboard.press('d');
    await expect(overlay(page)).toBeVisible();
    const box = await page.locator('[data-id="0.2"]').boundingBox();
    if (!box) throw new Error('The third card is not on screen');
    // Near the right edge, where the rulers lie over the cards in a small window.
    await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
    await expect(page.locator('[data-focus="true"]')).toHaveAttribute('data-id', '0.2');
    await page.waitForTimeout(600);

    await page.keyboard.down('Control');
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -20);
    await page.keyboard.up('Control');
    await expect(page.locator('#trail')).toContainText('/');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);

    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('#trail')).toContainText('/');
  });
}
