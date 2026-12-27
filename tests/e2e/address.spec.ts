import { expect, test, type Page } from '@playwright/test';
import { atRest } from './at-rest';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const focused = (page: Page) => page.locator('.card[data-focus="true"] .card-title').first();
const trail = (page: Page) => page.locator('#trail');
const status = (page: Page) => page.locator('#status');
const link = (page: Page, name: string) => page.getByRole('button', { name });

// These are about the list, except for the last ones. The galaxy is what an address without a view opens.
/** The address is written when the cards come to rest, or at once after a link or a click in the galaxy. */
const at = (page: Page, card: string, topic = 'swedish-pancakes') =>
  expect(page).toHaveURL(new RegExp(`/\\?topic=${topic}(&view=list)?${card && `#${card}`}$`));

const boxes = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [(card as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );
const entries = (page: Page) => page.evaluate(() => history.length);

const pinch = (page: Page, deltaY: number) =>
  page.locator('#stage').dispatchEvent('wheel', { deltaY, ctrlKey: true, clientX: 640, clientY: 400 });

/** Notes every change of the address, and where the cards were at that moment. */
const watchAddress = (page: Page) =>
  page.addInitScript(() => {
    const changes: string[] = [];
    Object.assign(window, { changes });
    for (const name of ['pushState', 'replaceState', 'back'] as const) {
      const real = history[name].bind(history) as (...args: unknown[]) => void;
      Object.assign(history, {
        [name]: (...args: unknown[]) => {
          changes.push(name);
          real(...args);
        },
      });
    }
  });
const changes = (page: Page) => page.evaluate(() => (window as unknown as { changes: string[] }).changes);

test('opening an address starts there, without moving', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=the-general&view=list#four-key-scenes/the-burning-bridge');
  const first = await boxes(page);
  await expect(trail(page)).toHaveText(/Four key scenes.*The burning bridge$/);
  await expect(page).toHaveTitle('The burning bridge · The General');
  await page.clock.runFor(2000);
  expect(await boxes(page)).toEqual(first);
  // The title still finds the card, and the address now uses the name its author gave it.
  await at(page, 'four-key-scenes/bridge', 'the-general');
});

test('reloading keeps the place, and Escape still returns along the link', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list#ingredients/~butter');
  await expect(focused(page)).toHaveText('Butter');
  await link(page, 'Go to Eggs and melted butter').click();
  await at(page, 'make-the-batter/~eggs-and-butter');
  await atRest(page);
  const before = await boxes(page);
  await page.reload();
  await expect(focused(page)).toHaveText('Eggs and melted butter');
  expect(await boxes(page)).toEqual(before);
  await expect(status(page)).toHaveText(/Escape returns to Butter$/);
  await press(page, 'Escape');
  await at(page, 'ingredients/~butter');
  await page.goForward();
  await expect(status(page)).toHaveText(/^Make the batter: Eggs and melted butter.*Escape returns to Butter$/);
});

test('Back and Forward retrace levels, with one entry for each', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list');
  const start = await entries(page);
  await press(page, 'ArrowDown', 'ArrowDown');
  await at(page, '~make-the-batter');
  await press(page, 'Enter');
  await at(page, 'make-the-batter');
  await press(page, 'ArrowDown');
  await at(page, 'make-the-batter/~thick-batter');
  await press(page, 'Enter');
  await at(page, 'make-the-batter/thick-batter');
  await expect(page).toHaveTitle('Flour, salt and half the milk · Swedish pancakes');
  expect(await entries(page)).toBe(start + 2);

  await page.goBack();
  await expect(focused(page)).toHaveText('Flour, salt and half the milk');
  await expect(trail(page)).toHaveText(/Make the batter$/);
  await page.goBack();
  await expect(trail(page)).toHaveText('Swedish pancakes');
  await expect(focused(page)).toHaveText('Make the batter');
  await page.goForward();
  await page.goForward();
  await expect(trail(page)).toHaveText(/Flour, salt and half the milk$/);
  expect(await entries(page)).toBe(start + 2);
});

test('Back does the same as Escape after a link', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list#ingredients');
  await press(page, 'ArrowUp');
  await at(page, 'ingredients/~butter');
  const start = await boxes(page);
  for (const back of [() => page.goBack(), () => press(page, 'Escape')]) {
    await link(page, 'Go to Eggs and melted butter').click();
    await at(page, 'make-the-batter/~eggs-and-butter');
    await expect(status(page)).toHaveText(/Escape returns to Butter$/);
    await back();
    await at(page, 'ingredients/~butter');
    await expect(status(page)).toHaveText(/^Ingredients: Butter/);
    await expect(status(page)).not.toHaveText(/Escape returns/);
    await expect.poll(() => boxes(page)).toEqual(start);
  }
  // Escape used the entry that was there, so Forward follows the link again.
  await page.goForward();
  await expect(focused(page)).toHaveText('Eggs and melted butter');
});

test('after a reload, Escape returns along two links, one after the other', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list#make-the-batter/~eggs-and-butter');
  await link(page, 'Linked from Butter').click();
  await at(page, 'ingredients/~butter');
  await link(page, 'Go to Heat the pan').click();
  await at(page, 'fry/~heat-the-pan');
  await page.reload();
  await expect(status(page)).toHaveText(/Escape returns to Butter$/);
  await press(page, 'Escape');
  await at(page, 'ingredients/~butter');
  await expect(status(page)).toHaveText(/Escape returns to Eggs and melted butter$/);
  await press(page, 'Escape');
  await at(page, 'make-the-batter/~eggs-and-butter');
});

test('Back returns to the card a link was on when it was only pointed at', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list#heartbeat');
  const box = await page.locator('[data-id="0.0.2"]').boundingBox();
  await page.mouse.move((box?.x ?? 0) + 100, (box?.y ?? 0) + 20);
  await expect(focused(page)).toHaveText('The heart refills');
  await at(page, 'heartbeat', 'one-second');
  await link(page, 'Linked from Energy waits').dispatchEvent('click');
  await at(page, 'camera-flash/~energy-waits', 'one-second');
  await page.goBack();
  await expect(focused(page)).toHaveText('The heart refills');
  await at(page, 'heartbeat/~refill', 'one-second');
});

test('Back glides, and carries on from where the cards are', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=swedish-pancakes&view=list#~make-the-batter');
  await page.clock.pauseAt(60_000);
  await press(page, 'Enter');
  await page.clock.runFor(2000);
  await at(page, 'make-the-batter');
  const height = () => page.$eval('[data-id="0.1"]', (card) => card.getBoundingClientRect().height);
  const heights = [await height()];
  await page.evaluate(
    () =>
      new Promise((done) => {
        window.addEventListener('popstate', done, { once: true });
        history.back();
      }),
  );
  for (let i = 0; i < 90; i++) {
    await page.clock.runFor(16);
    heights.push(await height());
  }
  const steps = heights.slice(1).map((now, i) => Math.abs(now - (heights[i] ?? NaN)));
  const distance = Math.abs((heights[0] ?? 0) - (heights.at(-1) ?? 0));
  expect(distance, 'the cards really were moving').toBeGreaterThan(100);
  expect(Math.max(...steps)).toBeLessThan(distance * 0.25);
});

test('the address never changes during a pinch or for pointing', async ({ page }) => {
  await watchAddress(page);
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=swedish-pancakes&view=list');
  await page.clock.pauseAt(60_000);
  for (const y of [250, 400, 550, 400]) {
    await page.mouse.move(640, y);
    await page.clock.runFor(1000);
  }
  await expect(page.locator('.card[data-focus="true"]').first()).not.toHaveAttribute('data-id', '0');
  expect(await changes(page), 'pointing').toEqual([]);
  // In, out and in again, never letting go.
  for (const deltaY of [...Array<number>(25).fill(-5), ...Array<number>(25).fill(5), ...Array<number>(25).fill(-5)]) {
    await pinch(page, deltaY);
    await page.clock.runFor(16);
  }
  expect(await changes(page), 'pinching').toEqual([]);
  await page.clock.runFor(2000);
  expect(await changes(page), 'at rest').toEqual(['replaceState', 'pushState']);
  expect(new URL(page.url()).hash).toMatch(/^#[a-z-]+$/);
});

test('moving in and out of cards does not fill the history', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list');
  const start = await entries(page);
  for (const card of ['ingredients', 'make-the-batter', 'rest', 'fry']) {
    await press(page, 'ArrowDown');
    await at(page, `~${card}`);
    await press(page, 'Enter');
    await at(page, card);
    await press(page, 'Escape');
    await at(page, `~${card}`);
  }
  expect(await entries(page)).toBe(start + 1);
});

test('a wrong address opens the closest card, and everything works from there', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list&name=someone#make-the-batter/no-such-card/~nor-this');
  await at(page, 'make-the-batter');
  await expect(trail(page)).toHaveText(/Make the batter$/);
  await press(page, 'ArrowDown');
  await at(page, 'make-the-batter/~thick-batter');
  // A pinch, with the pointer on the card in focus.
  const box = await page.locator('[data-id="0.1.0"]').boundingBox();
  await page.mouse.move((box?.x ?? 0) + 100, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await page.evaluate(
    async ([clientX, clientY]) => {
      for (let i = 0; i < 25; i++) {
        document.elementFromPoint(clientX, clientY)?.dispatchEvent(
          new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, clientX, clientY, deltaY: -5 }),
        );
        await new Promise(requestAnimationFrame);
      }
    },
    [(box?.x ?? 0) + 100, (box?.y ?? 0) + (box?.height ?? 0) / 2] as const,
  );
  await at(page, 'make-the-batter/thick-batter');
  await page.goBack();
  await expect(trail(page)).toHaveText(/Make the batter$/);
  await press(page, 'Escape');
  await at(page, '~make-the-batter');
  await expect(trail(page)).toHaveText('Swedish pancakes');
});

test('an unknown topic shows the first one, and the address follows once you move', async ({ page }) => {
  await page.goto('/?topic=no-such-topic&view=list#ingredients');
  await expect(trail(page)).toHaveText('Movies and books');
  await press(page, 'ArrowDown', 'Enter');
  await at(page, 'good-will', 'movies-and-books');
});

test('typing another card after the # glides there', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list#ingredients');
  await page.evaluate(() => (location.hash = 'Fry/~Flip'));
  await expect(focused(page)).toHaveText('Flip');
  await at(page, 'fry/~flip');
  await page.goBack();
  await expect(trail(page)).toHaveText(/Ingredients$/);
});

test('the topic menu starts a topic from the top, and Back returns to the card', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list#fry');
  await page.locator('#topic').selectOption('the-general');
  await at(page, '', 'the-general');
  await expect(trail(page)).toHaveText('The General');
  await page.goBack();
  await at(page, 'fry');
  await expect(trail(page)).toHaveText(/Fry$/);
  await expect(page.locator('#topic')).toHaveValue('swedish-pancakes');
});

test('criterion 1 holds while the address changes, with Back and Forward', async ({ page }, info) => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  await watchAddress(page);
  await page.goto('/?topic=swedish-pancakes&view=list#ingredients/~butter');
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const card = document.querySelector('[data-id="0.0"]') as HTMLElement;
    const record = { frames: [] as number[], heights: [] as number[] };
    Object.assign(window, { record });
    let last = performance.now();
    const watch = (now: number): void => {
      record.frames.push(now - last);
      last = now;
      record.heights.push(Math.round(card.getBoundingClientRect().height));
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  const waits: number[] = [];
  const move = async (act: () => Promise<unknown>, card: string): Promise<void> => {
    const start = Date.now();
    await act();
    await at(page, card);
    waits.push(Date.now() - start);
    // Back and Forward change the address first and move after. Little rest, which would flatter the result.
    await page.waitForTimeout(Math.max(100, 1500 - (Date.now() - start)));
  };
  const [butter, eggs] = ['ingredients/~butter', 'make-the-batter/~eggs-and-butter'];
  for (let round = 0; round < 2; round++) {
    await move(() => link(page, 'Go to Eggs and melted butter').click(), eggs);
    await move(() => page.goBack(), butter);
    await move(() => page.goForward(), eggs);
    await move(() => press(page, 'Escape'), butter);
  }
  const { frames, heights } = await page.evaluate(
    () => (window as unknown as { record: { frames: number[]; heights: number[] } }).record,
  );
  frames.shift();
  const moved = new Set(heights).size;
  expect(waits[0], 'a link is in the address at once').toBeLessThan(700);
  const count = (await changes(page)).length;
  frames.sort((a, b) => a - b);
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  const result = `address: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${frames.at(-1)?.toFixed(1)}, ${count} changes`;
  info.annotations.push({ type: 'frames', description: result });
  console.log(result);
  expect(moved, 'the cards really were moving').toBeGreaterThan(50);
  expect(count).toBeGreaterThan(0);
  expect(quick).toBeGreaterThanOrEqual(0.95);
});

const middle = async (page: Page, id: string) => {
  const box = await page.locator(`.card[data-id="${id}"]`).boundingBox();
  if (!box) throw new Error(`${id} is not on screen`);
  return [box.x + box.width / 2, box.y + box.height / 2] as const;
};

test('from the galaxy, Back leads out of a card, also while it is still growing', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await page.waitForTimeout(1200);
  const galaxy = await boxes(page);
  for (const wait of [1200, 120]) {
    await page.mouse.click(...(await middle(page, '0.6')));
    await page.waitForTimeout(wait);
    await at(page, 'interstellar', 'movies-and-books');
    await page.mouse.move(640, 1);
    await page.goBack();
    await expect(trail(page)).toHaveText('Movies and books');
    await at(page, '', 'movies-and-books');
    await expect.poll(() => boxes(page)).toEqual(galaxy);
  }
});

test('from the galaxy, Back returns along a link, and Escape agrees with it', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await page.waitForTimeout(1200);
  await page.mouse.click(...(await middle(page, '0.6')));
  await page.waitForTimeout(1200);
  await link(page, 'Go to The Forever War').click();
  await at(page, 'forever-war', 'movies-and-books');
  await page.goBack();
  await at(page, 'interstellar', 'movies-and-books');
  await expect(trail(page)).toHaveText(/Interstellar$/);
  await page.goForward();
  await expect(trail(page)).toHaveText(/The Forever War$/);
  await page.waitForTimeout(1200);
  await press(page, 'Escape');
  await at(page, 'interstellar', 'movies-and-books');
  await press(page, 'Escape');
  await at(page, '', 'movies-and-books');
});

test('Back turns around on the way along a link', async ({ page }) => {
  await page.goto('/?topic=movies-and-books#interstellar');
  await page.waitForTimeout(600);
  const start = await boxes(page);
  await link(page, 'Go to The Forever War').click();
  await at(page, 'forever-war', 'movies-and-books');
  await page.waitForTimeout(150);
  await page.goBack();
  await at(page, 'interstellar', 'movies-and-books');
  await expect(trail(page)).toHaveText(/Interstellar$/);
  await expect.poll(() => boxes(page)).toEqual(start);
  await expect(status(page)).not.toHaveText(/Escape returns/);
});

test('an address someone sends opens that movie, and Escape leads to the galaxy', async ({ page }) => {
  await page.goto('/?topic=movies-and-books#interstellar');
  await expect(trail(page)).toHaveText(/Interstellar$/);
  await expect(page).toHaveTitle('Interstellar · Movies and books');
  await expect(link(page, 'Go to The Forever War')).toBeVisible();
  await press(page, 'Escape');
  await expect(trail(page)).toHaveText('Movies and books');
  await expect(page.locator('.card[data-sky="card"]')).toHaveCount(28);
});

test('the address says when the topic is shown as a list, and a reload keeps it', async ({ page }) => {
  await page.goto('/?topic=movies-and-books');
  await page.waitForTimeout(1200);
  const start = await entries(page);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page).toHaveURL(/\?topic=movies-and-books&view=list$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Galaxy', exact: true }).click();
  await expect(page).toHaveURL(/\?topic=movies-and-books$/);
  expect(await entries(page), 'a view is no place to go back to').toBe(start);
});
