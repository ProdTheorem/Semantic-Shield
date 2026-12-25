import { expect, test, type Page } from '@playwright/test';

const rest = (page: Page) => page.waitForTimeout(900);
const names = (page: Page) => page.locator('.link-tags[data-shown="true"] .link');
const status = (page: Page) => page.locator('#status');

test('every sort of link has its own line and is named from both ends', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await rest(page);
  await page.keyboard.press('ArrowDown');
  await expect(status(page)).toContainText('In the movie: A People\'s History. Same feeling: Ordinary People, Normal People');
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(names(page).nth(0)).toContainText('In the movie: Will tells his therapist to read it');
  await expect(names(page).nth(1)).toContainText('Same feeling: A therapist slowly gets through');
  const dashes = (sort: number) =>
    page.locator(`.link-line[data-sort="${sort}"]`).first().evaluate((line) => getComputedStyle(line).strokeDasharray);
  expect(new Set([await dashes(0), await dashes(1), await dashes(2)]).size).toBe(3);
  await names(page).nth(0).click();
  await rest(page);
  await expect(page.locator('#trail [aria-current]')).toHaveText("A People's History");
  await expect(names(page).filter({ hasText: 'Good Will Hunting' })).toContainText('In the movie: ');
});

test('a topic with many cards fits the window as a galaxy, and scrolls as a list', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await rest(page);
  const taller = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(await taller(), 'galaxy').toBeLessThanOrEqual(0);
  const galaxy = await page.locator('.card[data-sky="card"]').count();
  expect(galaxy).toBe(28);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await rest(page);
  expect(await taller(), 'list').toBeGreaterThan(0);
  const last = page.locator('.card[data-id="0.27"]');
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('.card-title')).toBeInViewport();
  await page.getByRole('button', { name: 'Galaxy', exact: true }).click();
  await rest(page);
  expect(await taller(), 'and back').toBeLessThanOrEqual(0);
});

test('going from a scrolled list to the galaxy halfway and back leaves the list as it was', async ({ page }) => {
  await page.goto('/?topic=movies-and-books&view=list');
  await rest(page);
  const rows = () => page.$$eval('.card[data-shown="true"]', (cards) => cards.map((card) => Math.round(card.getBoundingClientRect().height)));
  const before = await rows();
  const wrong = await page.evaluate(async () => {
    const press = (name: string): void => document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
    press('Galaxy');
    let wrong = 0;
    for (let i = 0; i < 40; i++) {
      if (i === 5) press('List');
      await new Promise(requestAnimationFrame);
      for (const card of document.querySelectorAll('.card')) {
        const { x, y, width, height } = card.getBoundingClientRect();
        if (![x, y, width, height].every(Number.isFinite)) wrong++;
      }
    }
    return wrong;
  });
  expect(wrong).toBe(0);
  await rest(page);
  expect(await rows()).toEqual(before);
});
