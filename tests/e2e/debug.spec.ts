import { expect, test, type Page } from '@playwright/test';

const overlay = (page: Page) => page.locator('#debug-overlay');
const button = (page: Page) => page.getByRole('button', { name: 'Debug' });

/** Without moving the pointer, which would choose a card on the way. */
const press = (page: Page) => button(page).dispatchEvent('click');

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
  await page.goto('/?topic=one-second&view=list');
});

test('the button switches the debug overlay, and typing does not', async ({ page }) => {
  await page.keyboard.type('dune');
  await expect(page.locator('#finder input')).toHaveValue('dune');
  await page.keyboard.press('Escape');
  await expect(overlay(page)).toHaveCount(0);
  await press(page);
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

/** Waits until the zoom has arrived inside a card, however slow the machine is. */
const arrivedIn = (page: Page, id: string) =>
  expect
    .poll(() =>
      page.evaluate((card) => {
        const height = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().height ?? 0;
        return height('#stage') - height(`[data-id="${card}"]`);
      }, id),
    )
    .toBe(0);

test('nothing is drawn while the debug overlay is off', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await arrivedIn(page, '0.0');
  expect(await drawn(page)).toBe(0);

  await press(page);
  await page.keyboard.press('Escape');
  await expect.poll(() => drawn(page)).toBeGreaterThan(0);

  // Count at the very moment it is switched off: the cards may still be moving until then.
  await page.evaluate(() => {
    const counter = window as unknown as { drawn: number; drawnAtSwitchOff: number };
    window.addEventListener('keydown', () => (counter.drawnAtSwitchOff = counter.drawn), { once: true });
  });
  await press(page);
  await expect(overlay(page)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await arrivedIn(page, '0.0');
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect.poll(() => page.evaluate(() => document.getElementById('stage')?.clientHeight)).toBe(612);
  await arrivedIn(page, '0.0');
  const atSwitchOff = await page.evaluate(
    () => (window as unknown as { drawnAtSwitchOff: number }).drawnAtSwitchOff,
  );
  expect(atSwitchOff).toBeGreaterThan(0);
  expect(await drawn(page)).toBe(atSwitchOff);
});

for (const size of [{ width: 1280, height: 800 }, { width: 700, height: 600 }]) {
  test(`pointer input reaches the cards through the debug overlay at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await press(page);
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

for (const size of [{ width: 1280, height: 800 }, { width: 700, height: 600 }]) {
  test(`a link can be followed and returned from with the debug overlay on at ${size.width} px`, async ({ page }) => {
    const focused = page.locator('.card[data-focus="true"] .card-title');
    await page.setViewportSize(size);
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page);
    await expect(overlay(page)).toBeVisible();
    for (const key of ['ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown')]) await page.keyboard.press(key);
    await expect(focused).toHaveText('Butter');
    // A real click, so it fails when the overlay covers the name.
    await page.getByRole('button', { name: 'Go to Eggs and melted butter' }).click();
    await expect(focused).toHaveText('Eggs and melted butter');
    await expect(page.locator('#status')).toHaveText(/Escape returns to Butter$/);
    await page.keyboard.press('Escape');
    await expect(focused).toHaveText('Butter');
    await expect(page.locator('#status')).toHaveText(/^Ingredients: Butter/);
    await expect(overlay(page)).toBeVisible();
  });
}
