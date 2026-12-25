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

test('a card keeps its text all the way from the galaxy until it fills the window', async ({ page }) => {
  await open(page, 'topic=one-second');
  const card = page.locator('.card[data-id="0.0"]');
  const box = await card.boundingBox();
  if (!box) throw new Error('No card');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(card).toHaveAttribute('data-detail', '2');
  // Looks in every frame, with a small step of the pinch in each.
  const seen = await card.evaluate(async (element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const place = { clientX: x + width / 2, clientY: y + height / 2 };
    const without: number[] = [];
    let widest = 0;
    for (let i = 0; i < 90 && widest < 740; i++) {
      element.dispatchEvent(new WheelEvent('wheel', { ...place, deltaY: -1.5, ctrlKey: true, bubbles: true, cancelable: true }));
      await new Promise(requestAnimationFrame);
      const now = Math.round(element.getBoundingClientRect().width);
      widest = Math.max(widest, now);
      if (Number((element as HTMLElement).dataset.detail) < 2) without.push(now);
    }
    return { without, widest };
  });
  expect(seen.widest, 'it really grew').toBeGreaterThan(700);
  expect(seen.without, 'widths at which the text was gone').toEqual([]);
});

test('after Back the menu shows the topic you are looking at', async ({ page }) => {
  await open(page, 'topic=swedish-pancakes');
  await page.locator('#topic').selectOption('one-second');
  await expect(page.locator('#trail [aria-current]')).toHaveText('One second');
  await page.goBack();
  await expect(page.locator('#trail [aria-current]')).toHaveText('Swedish pancakes');
  await expect(page.locator('#topic')).toHaveValue('swedish-pancakes');
});

test('on the timeline the pointer can slide along a line of dots, and a click goes into the one it is on', async ({ page }) => {
  await open(page, 'topic=one-second&view=timeline');
  const dots = await page.$$eval('.card[data-id^="0.2."]', (cards) =>
    cards.map((card) => card.getBoundingClientRect()).map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 })),
  );
  const last = dots.at(-1);
  if (!last || dots.length < 3) throw new Error('No line of dots');
  for (const [index, { x, y }] of dots.entries()) {
    await page.mouse.move(x, y, { steps: 4 });
    await page.waitForTimeout(500);
    await expect(chosen(page)).toHaveAttribute('data-id', `0.2.${index}`);
  }
  await page.mouse.click(last.x, last.y);
  await page.waitForTimeout(900);
  await expect(chosen(page)).toHaveAttribute('data-id', `0.2.${dots.length - 1}`);
});

test('dots stay dots on the way to the list and back', async ({ page }) => {
  await open(page, 'topic=one-second');
  for (const name of ['List', 'Galaxy']) {
    const widest = await page.evaluate(async (name) => {
      const inner = [...document.querySelectorAll<HTMLElement>('.card')].filter(({ dataset }) => dataset.id?.split('.').length === 3);
      document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
      let widest = 0;
      for (let i = 0; i < 50; i++) {
        await new Promise(requestAnimationFrame);
        for (const card of inner) if (card.dataset.shown === 'true') widest = Math.max(widest, card.getBoundingClientRect().width);
      }
      return widest;
    }, name);
    expect(widest, name).toBeLessThan(30);
  }
});

test('a view button leads out of a card to that view', async ({ page }) => {
  await open(page, 'topic=one-second');
  for (const name of ['Timeline', 'List', 'Galaxy']) {
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    await expect(page.locator('#trail [aria-current]')).not.toHaveText('One second');
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(700);
    await expect(page.locator('#trail [aria-current]')).toHaveText('One second');
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
});

test('a drag inside the cards is not a click', async ({ page }) => {
  await open(page, 'topic=one-second&view=list');
  await page.mouse.move(600, 300);
  await page.mouse.down();
  await page.mouse.move(600, 620, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  await expect(page.locator('#trail [aria-current]')).toHaveText('One second');
  await page.mouse.click(600, 300);
  await page.waitForTimeout(700);
  await expect(page.locator('#trail [aria-current]')).not.toHaveText('One second');
});

test('a dot loses its colour the moment it becomes a card', async ({ page }) => {
  await open(page, 'topic=one-second');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(700);
  const flashes = await page.evaluate(async () => {
    const accent = getComputedStyle(document.querySelector('#view [aria-pressed="true"]') as Element).color;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    let flashes = 0;
    for (let i = 0; i < 50; i++) {
      await new Promise(requestAnimationFrame);
      for (const card of document.querySelectorAll('.card[data-shown="true"]')) {
        if (card.getBoundingClientRect().width > 40 && getComputedStyle(card).backgroundColor === accent) flashes++;
      }
    }
    return flashes;
  });
  expect(flashes).toBe(0);
});
