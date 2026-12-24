import { expect, test, type Page } from '@playwright/test';

// What the reviewers of phase 3 found. Every test here failed before its fix.
const open = async (page: Page, query: string): Promise<void> => {
  await page.goto(`/?${query}`);
  await page.waitForTimeout(700);
};
const status = (page: Page) => page.locator('#status');
const chosen = (page: Page) => page.locator('.card[data-focus="true"]');

test('an arrow right after leaving through the path really opens a card', async ({ page }) => {
  await open(page, 'topic=one-second');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  // Inside the page, so that the key comes in the first frame on every machine.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#trail button')?.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
  });
  await page.waitForTimeout(900);
  await expect(chosen(page)).toHaveAttribute('data-detail', '2');
});

test('voice control can click a card by its name, in the galaxy and in the list', async ({ page }) => {
  // A click without a place in the window, as such tools send it.
  const press = (name: string) => page.getByRole('button', { name, exact: true }).first().evaluate((title) => (title as HTMLElement).click());
  for (const view of ['galaxy', 'list']) {
    await open(page, `topic=one-second&view=${view}`);
    await press('Blink');
    await page.waitForTimeout(900);
    await expect(page.locator('#trail [aria-current]')).toHaveText('Blink');
  }
  await press('The lid rises');
  await expect(page.locator('#trail [aria-current]')).toHaveText('The lid rises');
});

test('at 400% browser zoom an open card fits the window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  for (const query of ['topic=the-general', 'topic=the-general&view=timeline']) {
    await open(page, query);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(900);
    const [right, text] = await chosen(page).evaluate((card) => [
      card.getBoundingClientRect().right,
      card.querySelector('.card-body')?.getBoundingClientRect().right ?? Infinity,
    ]);
    expect(right).toBeLessThanOrEqual(320);
    expect(text).toBeLessThanOrEqual(320);
  }
});

test('a screen reader hears what the lines of the galaxy show, and that a card closed', async ({ page }) => {
  await open(page, 'topic=the-general&view=timeline');
  await page.keyboard.press('ArrowDown');
  await expect(status(page)).toContainText('The true story');
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText('The true story closed');
  await open(page, 'topic=this-engine');
  await page.keyboard.press('ArrowDown');
  await expect(status(page)).toContainText('Linked to ');
  await page.keyboard.press('Enter');
  await expect(status(page), 'the scores, also where the chart has no room').toContainText(/Length \d+%, Imports \d+%/);
});

test('on the timeline a title beside its mark has no frame, so it does not look like a time', async ({ page }) => {
  await open(page, 'topic=swedish-pancakes&view=timeline');
  const background = (id: string) => page.locator(`.card[data-id="${id}"]`).evaluate((card) => getComputedStyle(card).backgroundImage + getComputedStyle(card).backgroundColor);
  expect(await background('0.4')).toBe('nonergba(0, 0, 0, 0)');
  expect(await background('0.3')).not.toBe('nonergba(0, 0, 0, 0)');
});
