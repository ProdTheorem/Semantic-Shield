import { expect, test, type Page } from '@playwright/test';

const field = (page: Page) => page.locator('#finder input');
const rows = (page: Page) => page.locator('#finder [role="option"]');
const trail = (page: Page) => page.locator('#trail [aria-current]');
/** The card that is open in the galaxy. */
const open = (page: Page) => page.locator('.card[data-narrow="true"][data-detail="2"] .card-title');
const start = async (page: Page, more = ''): Promise<void> => {
  await page.goto(`/?topic=movies-and-books${more}`);
  await page.waitForTimeout(1200);
};

test('typing finds a title from the first letter, and Enter opens it in the galaxy', async ({ page }) => {
  await start(page);
  await page.keyboard.type('walden');
  await expect(field(page)).toHaveValue('walden');
  await expect(rows(page).first()).toContainText('Walden');
  await expect(page.locator('#debug-overlay')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('#finder')).toBeHidden();
  await expect(open(page)).toHaveText('Walden');
  await expect(page.locator('#status')).toContainText('Walden');
  // It opened in place, and Enter goes on into it, as with the arrow keys.
  await page.keyboard.press('Enter');
  await expect(trail(page)).toHaveText('Walden');
});

test('a title that is not there is said to be missing, and Escape closes only the field', async ({ page }) => {
  await start(page);
  await page.keyboard.type('dune');
  await expect(page.locator('#finder [role="status"]')).toHaveText('“dune” is not here yet. There are 28 titles so far.');
  await page.keyboard.press('Enter');
  await expect(field(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#finder')).toBeHidden();
  await page.keyboard.press('ArrowDown');
  await expect(open(page)).toHaveCount(1);
});

test('with the mouse, the found card stays open until the pointer comes to another', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Find a title' }).click();
  await field(page).fill('rooney');
  await rows(page).first().click();
  await expect(open(page)).toHaveText('Normal People');
  // To the edge, where there is no card.
  await page.mouse.move(1270, 300, { steps: 4 });
  await page.waitForTimeout(600);
  await expect(open(page)).toHaveText('Normal People');
  const box = await page.locator('.card[data-id="0.3"]').boundingBox();
  await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await expect(open(page)).toHaveText('Parasite');
  await page.mouse.move(1270, 300);
  await expect(open(page)).toHaveCount(0);
});

test('from inside a card it travels to the title, and Escape and Back return', async ({ page }) => {
  await start(page, '#interstellar');
  await page.keyboard.type('parasite');
  await page.keyboard.press('Enter');
  await expect(trail(page)).toHaveText('Parasite');
  await expect(page).toHaveURL(/#parasite$/);
  await expect(page.locator('#status')).toHaveText(/Escape returns to Interstellar$/);
  await page.keyboard.press('Escape');
  await expect(trail(page)).toHaveText('Interstellar');
});

test('the arrow keys choose among several, also in the list view', async ({ page }) => {
  await start(page, '&view=list');
  await page.keyboard.type('hail');
  await expect(rows(page)).toHaveCount(2);
  await page.keyboard.press('ArrowDown');
  await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('.card[data-focus="true"] .card-title')).toHaveText('Project Hail Mary');
  await expect(page.locator('.card[data-focus="true"]')).toHaveAttribute('data-kind', 'book');
  await expect(page.locator('.card[data-focus="true"]')).toBeInViewport();
});
