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

test('a movie you go into is still there afterwards, also after turning back halfway', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await rest(page);
  const movie = page.locator('.card[data-id="0.8"]');
  const box = await movie.boundingBox();
  if (!box) throw new Error('The movie is not in the galaxy');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // Every frame on the way: once the card has started to grow it never goes away.
  const faintest = await movie.evaluate(async (card) => {
    let least = 1;
    for (let i = 0; i < 70; i++) {
      await new Promise(requestAnimationFrame);
      least = Math.min(least, Number(getComputedStyle(card).opacity));
    }
    return least;
  });
  expect(faintest).toBeGreaterThan(0.9);
  await expect(movie.locator('.card-detail')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 'nothing to scroll to').toBe(0);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(movie).toHaveCSS('opacity', '1');
  await expect(movie).toHaveAttribute('data-focus', 'true');
});

test('a scrolled list does not jump on the way to the galaxy, halfway back, or when the window changes', async ({ page }) => {
  await page.goto('/?topic=movies-and-books&view=list');
  await rest(page);
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(100);
  await page.setViewportSize({ width: 1270, height: 700 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY), 'after a resize').toBe(400);
  const jumps = await page.evaluate(async () => {
    const press = (name: string): void => document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
    const tops = (): number[] => [...document.querySelectorAll('.card[data-id^="0."]')].map((card) => card.getBoundingClientRect().y);
    const jumps: number[] = [];
    for (const name of ['Galaxy', 'List']) {
      const before = tops();
      press(name);
      // No time has passed yet, so nothing may have moved at all, however slow the computer is.
      const after = tops();
      jumps.push(Math.max(...after.map((y, i) => Math.abs(y - (before[i] ?? 0)))));
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    }
    return jumps;
  });
  expect(jumps[0], 'to the galaxy').toBeLessThan(1.5);
  expect(jumps[1], 'and back halfway').toBeLessThan(1.5);
  await rest(page);
  expect(await page.evaluate(() => scrollY), 'the list is where it was').toBe(400);
});

test('from a book you find movies, each with its reason', async ({ page }) => {
  await page.goto('/?topic=movies-and-books&view=list');
  await rest(page);
  await page.locator('.card[data-id="0.12"]').click();
  await rest(page);
  await expect(page.locator('#trail [aria-current]')).toHaveText("A People's History");
  await expect(names(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Go to Parasite, movie. Same feeling: Who gets rich, and who does the work' })).toBeVisible();
  await names(page).filter({ hasText: 'Parasite' }).click();
  await page.waitForTimeout(150);
  // Turned back on the way. From the list the same link leads to the row of the movie, and Enter into it.
  await page.keyboard.press('Escape');
  await rest(page);
  await names(page).filter({ hasText: 'Parasite' }).click();
  await rest(page);
  await expect(page.locator('.card[data-focus="true"] .card-title')).toHaveText('Parasite');
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(page.locator('#trail [aria-current]')).toHaveText('Parasite');
  await expect(names(page).filter({ hasText: "A People's History" })).toContainText('Same feeling: Who gets rich');
});
