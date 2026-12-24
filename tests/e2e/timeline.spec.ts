import { expect, test, type Page } from '@playwright/test';
import { atRest } from './at-rest';

const TIMED = ['one-second', 'swedish-pancakes', 'the-general'];
const rest = (page: Page) => page.waitForTimeout(900);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const here = (page: Page) => page.locator('#trail [aria-current]');
const open = async (page: Page, topic = 'swedish-pancakes'): Promise<void> => {
  await page.goto(`/?topic=${topic}&view=timeline`);
  await rest(page);
};
const card = (page: Page, title: string) =>
  page.locator('.card[data-sky="card"]', { has: page.getByText(title, { exact: true }) });
const box = async (page: Page, title: string) => {
  const found = await card(page, title).boundingBox();
  if (!found) throw new Error(`${title} is not there`);
  return { ...found, middle: { x: found.x + found.width / 2, y: found.y + 19 } };
};
const picture = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [(element as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

for (const topic of TIMED) {
  for (const [width, height] of [[1280, 800], [1000, 640], [390, 800]] as const) {
    test(`timeline, readable: ${topic} shows titles that are whole and apart at ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, topic);
      const problems = await page.$$eval('.card[data-sky="card"]', (cards) => {
        const boxes = cards.map((element) => ({ name: element.querySelector('.card-title')?.textContent, box: element.getBoundingClientRect(), element }));
        return boxes.flatMap(({ name, box, element }, index) => [
          ...(box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight ? [`${name} leaves the window`] : []),
          ...[...element.querySelectorAll('.card-title, .card-label')]
            .filter((text) => text.scrollWidth > text.clientWidth + 1 || text.getBoundingClientRect().right > box.right + 0.5)
            .map((text) => `${text.textContent} is cut off`),
          ...boxes
            .slice(index + 1)
            .filter((other) => box.left < other.box.right && other.box.left < box.right && box.top < other.box.bottom && other.box.top < box.bottom)
            .map((other) => `${name} overlaps ${other.name}`),
        ]);
      });
      expect(problems).toEqual([]);
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(300, 0);
      expect(await page.evaluate(() => scrollX), 'the page does not scroll sideways').toBe(0);
      const switches = await page.locator('#view').boundingBox();
      expect((switches?.x ?? Infinity) + (switches?.width ?? 0)).toBeLessThanOrEqual(width);
    });
  }
}

test('the switch is only there for topics that have times', async ({ page }) => {
  await page.goto('/?topic=this-engine&view=timeline');
  await expect(button(page, 'Timeline')).toBeHidden();
  await expect(button(page, 'Galaxy')).toHaveAttribute('aria-pressed', 'true');
  await open(page);
  await expect(button(page, 'Timeline')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#topic').selectOption('one-second');
  await expect(here(page)).toHaveText('One second');
  await expect(button(page, 'Timeline'), 'another topic opens in the same view').toHaveAttribute('aria-pressed', 'true');
});

for (const [from, to] of [['Galaxy', 'Timeline'], ['Timeline', 'List'], ['List', 'Timeline'], ['Timeline', 'Galaxy']] as const) {
  test(`timeline, one movement: ${from} glides to ${to}, and can turn back midway`, async ({ page }) => {
    await page.goto(`/?topic=swedish-pancakes&view=${from.toLowerCase()}`);
    await rest(page);
    const start = await picture(page);
    // Everything from here on happens inside the page, so that "midway" means the same on every machine.
    const { largest, midway } = await page.evaluate(
      async ([from, to]) => {
        const press = (name: string): void => document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
        const cards = [...document.querySelectorAll<HTMLElement>('.card')].slice(1);
        const centres = (): number[] => cards.flatMap((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return [x + width / 2, y + height / 2];
        });
        const first = centres();
        let last = first;
        let largest = 0;
        let midway = 0;
        press(to);
        for (let i = 0; i < 60; i++) {
          if (i === 6) press(from);
          await new Promise(requestAnimationFrame);
          const now = centres();
          largest = Math.max(largest, ...now.map((value, n) => Math.abs(value - (last[n] ?? 0))));
          if (i === 6) midway = Math.max(...now.map((value, n) => Math.abs(value - (first[n] ?? 0))));
          last = now;
        }
        return { largest, midway };
      },
      [from, to] as const,
    );
    expect(midway, 'the cards were on their way').toBeGreaterThan(20);
    expect(largest, 'no card jumps').toBeLessThan(330);
    await rest(page);
    expect(await picture(page), 'back where it began').toEqual(start);
    await button(page, to).click();
    await rest(page);
    await expect(button(page, to)).toHaveAttribute('aria-pressed', 'true');
    expect(await picture(page)).not.toEqual(start);
  });
}

test('timeline, reachable: arrows open cards, Enter goes in and Escape leads back to the timeline', async ({ page }) => {
  await open(page);
  const start = await picture(page);
  const opened = page.locator('.card[data-focus="true"]');
  await page.keyboard.press('ArrowUp');
  await expect(opened.locator('.card-title'), 'the first arrow always opens a card').toHaveText('Make the batter');
  for (let i = 0; i < 8 && (await opened.locator('.card-title').textContent()) !== 'Fry'; i++) {
    await page.keyboard.press('ArrowDown');
    await atRest(page);
  }
  await rest(page);
  await expect(opened.locator('.card-title')).toHaveText('Fry');
  await expect(opened, 'a wide card shows its text too').toHaveAttribute('data-detail', '2');
  await expect(page.locator('#status')).toContainText('From minute 15 to 35. A hot pan and very little batter.');
  await page.keyboard.press('Enter');
  await rest(page);
  await expect(here(page)).toHaveText('Fry');
  await page.keyboard.press('Escape');
  await rest(page);
  await page.keyboard.press('Escape');
  await rest(page);
  await expect(here(page)).toHaveText('Swedish pancakes');
  expect(await picture(page)).toEqual(start);
});

test('timeline, reachable: a click goes into a card, and its place on the axis is where it was', async ({ page }) => {
  await open(page);
  const [resting, frying] = [await box(page, 'Let it rest'), await box(page, 'Fry')];
  expect(frying.width / resting.width).toBeCloseTo(2, 1);
  expect(Math.abs(frying.x - resting.x - resting.width)).toBeLessThan(2);
  await page.mouse.click(frying.middle.x, frying.middle.y);
  await rest(page);
  await expect(here(page)).toHaveText('Fry');
});

test('timeline, reachable: the first tap opens a card and the second goes in', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  await open(page);
  const { middle } = await box(page, 'Let it rest');
  await page.touchscreen.tap(middle.x, middle.y);
  await rest(page);
  await expect(here(page)).toHaveText('Swedish pancakes');
  await expect(card(page, 'Let it rest')).toHaveAttribute('data-detail', '2');
  const now = await box(page, 'Let it rest');
  await page.touchscreen.tap(now.middle.x, now.middle.y);
  await rest(page);
  await expect(here(page)).toHaveText('Let it rest');
  await context.close();
});

test('timeline: a screen reader hears which view was chosen', async ({ page }) => {
  await open(page);
  for (const name of ['Galaxy', 'List', 'Timeline']) {
    await button(page, name).click();
    await expect(page.locator('#status')).toContainText(`${name} view. Swedish pancakes`);
  }
});

test('timeline: a dot is hollow when it has no time of its own', async ({ page }) => {
  await open(page, 'one-second');
  const fill = (title: string) =>
    page.locator('.card[data-sky="dot"]', { has: page.getByText(title, { exact: true }) }).evaluate((dot) => getComputedStyle(dot).backgroundColor);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await fill('The valves close')).toBe(background);
  expect(await fill('The heart refills')).not.toBe(background);
});

test('timeline: a new window size places the cards anew, at once', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 1000, height: 700 });
  await rest(page);
  const resized = await picture(page);
  await page.reload();
  await rest(page);
  expect(resized).toEqual(await picture(page));
});

test('criterion 1 of phase 3: at least 95% of frames take 20 ms or less while the views change', async ({ page }) => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  await open(page, 'the-general');
  const frames = await page.evaluate(async () => {
    const times: number[] = [];
    let last = await new Promise(requestAnimationFrame);
    for (const name of ['Galaxy', 'List', 'Timeline', 'Galaxy', 'Timeline', 'List']) {
      document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
      for (let i = 0; i < 45; i++) {
        const now = await new Promise<number>(requestAnimationFrame);
        times.push(now - last);
        last = now;
      }
    }
    return times;
  });
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  console.log(`views: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${Math.max(...frames).toFixed(1)}`);
  expect(quick).toBeGreaterThanOrEqual(0.95);
});
