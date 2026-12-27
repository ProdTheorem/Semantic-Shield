import { expect, test, type Page } from '@playwright/test';

const atRest = (page: Page) => page.waitForTimeout(900);
const depth = async (page: Page) => (await page.locator('#trail').textContent())?.split('/').length ?? 0;

test.beforeEach(async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await page.mouse.move(640, 400);
  await atRest(page);
});

test('every slow step of Ctrl+scroll moves one level, in and out', async ({ page }) => {
  await page.keyboard.down('Control');
  // The first is a normal mouse step, the second the small one macOS reports for a slow turn.
  for (const [delta, expected] of [[-100, 2], [-4, 3], [100, 2], [4, 1]] as const) {
    await page.mouse.wheel(0, delta);
    await atRest(page);
    expect(await depth(page), `after ${delta}`).toBe(expected);
  }
  await page.keyboard.up('Control');
});

test('the trail leads back out with a click, one or more levels', async ({ page }) => {
  await page.mouse.click(640, 400);
  await atRest(page);
  await page.mouse.click(640, 400);
  await atRest(page);
  expect(await depth(page)).toBe(3);
  await page.locator('#trail').getByRole('button').nth(1).click();
  await atRest(page);
  expect(await depth(page)).toBe(2);
  await page.locator('#trail').getByRole('button', { name: 'One second' }).click();
  await atRest(page);
  await expect(page.locator('#trail')).toHaveText('One second');
  await expect(page.locator('#trail').getByRole('button')).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.card[data-focus="true"]')).not.toHaveAttribute('data-id', '0');
});
