import { expect, test, type Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const button = (page: Page) => page.locator('#tour');
const caption = (page: Page) => page.locator('#tour-caption');
const status = (page: Page) => page.locator('#status');
const trail = (page: Page) => page.locator('#trail');
const focused = (page: Page) => page.locator('.card[data-focus="true"]').first();

const boxes = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [(card as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

/** The test holds the clock, so a slow machine sees the same tour. */
async function open(page: Page, topic = 'one-second'): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.goto(`/?topic=${topic}`);
  await page.clock.pauseAt(60_000);
}

const FRAME = 16;
const SETTLED = 1500;
/** Longer than a whole tour. */
const LONG = 26_000;
/** Moments in the tour of "One second", in milliseconds: gliding into the first card, and along the link. */
const MOMENTS = { 'gliding in': 3040, 'at rest': 5600, 'travelling along the link': 12_200 };

/** Runs the tour to its end and lists every caption with where it is at that time. */
async function wholeTour(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let time = 0; time < LONG && (await button(page).textContent()) === 'Stop'; time += 200) {
    const now = (await caption(page).textContent()) ?? '';
    if (seen.at(-1) !== now) seen.push(now);
    await page.clock.runFor(200);
  }
  return seen;
}

test('nothing starts by itself, and the button shows the topic and hands back the controls', async ({ page }) => {
  await open(page);
  const start = await boxes(page);
  await page.clock.runFor(LONG);
  expect(await boxes(page)).toEqual(start);
  await expect(caption(page)).toBeHidden();

  await button(page).click();
  const began = await page.evaluate(() => performance.now());
  const captions = await wholeTour(page);
  const took = (await page.evaluate(() => performance.now())) - began;
  expect(captions).toEqual([
    'This is One second: cards inside a card',
    'Moving closer shows more',
    'Closer still, and a card shows everything it has',
    'This card links to another: Wingbeat',
    'A link takes you there, wherever it is',
    'Wingbeat has cards inside it too',
    'And back out to the whole. Your turn',
  ]);
  expect(took).toBeGreaterThan(17_000);
  expect(took).toBeLessThan(24_000);
  await expect(caption(page)).toBeHidden();
  await expect(status(page)).toHaveText('One second');
  await page.clock.runFor(SETTLED);
  expect(await boxes(page), 'back where it began').toEqual(start);
});

for (const topic of ['swedish-pancakes', 'the-general', 'this-engine']) {
  test(`the tour of ${topic} travels along a link and comes back out`, async ({ page }) => {
    await open(page, topic);
    await button(page).click();
    const captions = await wholeTour(page);
    expect(captions).toContain('A link takes you there, wherever it is');
    await expect(button(page)).toHaveText('Tour');
    await expect(trail(page).locator('button')).toHaveCount(0);
  });
}

const middle = async (page: Page, selector: string): Promise<[number, number]> => {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`Nothing at ${selector}`);
  return [box.x + box.width / 2, box.y + box.height / 2];
};
const wheel = (page: Page, options: { deltaY: number; ctrlKey?: boolean }) =>
  page.locator('#stage').dispatchEvent('wheel', { clientX: 640, clientY: 400, bubbles: true, cancelable: true, ...options });

const stops: Record<string, (page: Page) => Promise<void>> = {
  Escape: (page) => press(page, 'Escape'),
  'an arrow key': (page) => press(page, 'ArrowDown'),
  'another key': (page) => press(page, 'x'),
  'a click on the cards': async (page) => page.mouse.click(...(await middle(page, '#stage'))),
  'a pinch': (page) => wheel(page, { deltaY: -5, ctrlKey: true }),
  scrolling: (page) => wheel(page, { deltaY: 5 }),
  'the Stop button': (page) => button(page).click(),
  'Enter on the Stop button': async (page) => {
    await button(page).focus();
    await press(page, 'Enter');
  },
};

for (const [name, stop] of Object.entries(stops)) {
  for (const [moment, time] of Object.entries(MOMENTS)) {
    test(`${name} stops the tour while ${moment}, without a jump`, async ({ page }) => {
      await open(page);
      await button(page).click();
      await page.clock.runFor(time);
      const heights = () =>
        page.$$eval('.card', (cards) => cards.map((card) => (card as HTMLElement).getBoundingClientRect().height));
      const before = await heights();
      await page.clock.runFor(FRAME);
      const steps = [await heights()];
      const travelled = Math.max(...before.map((height, i) => Math.abs(height - (steps[0]?.[i] ?? NaN))));
      if (moment !== 'at rest') expect(travelled, 'the cards really were moving').toBeGreaterThan(1);

      await stop(page);
      await expect(button(page)).toHaveText('Tour');
      await expect(caption(page)).toBeHidden();
      for (let frame = 0; frame < 60; frame++) {
        await page.clock.runFor(FRAME);
        steps.push(await heights());
      }
      const biggest = Math.max(
        ...steps.slice(1).flatMap((now, i) => now.map((height, card) => Math.abs(height - (steps[i]?.[card] ?? NaN)))),
      );
      // The same limit as for breaking off a journey: a tenth of the stage in one frame.
      expect(biggest).toBeLessThan(71);

      await page.clock.runFor(SETTLED);
      const rest = await boxes(page);
      await page.clock.runFor(LONG);
      expect(await boxes(page), 'the tour does not go on').toEqual(rest);
    });
  }
}

test('Escape only stops: the visitor stays where the cards are', async ({ page }) => {
  await open(page);
  await button(page).click();
  await page.clock.runFor(MOMENTS['at rest']);
  await expect(trail(page)).toHaveText(/Camera flash$/);
  const there = await boxes(page);
  await press(page, 'Escape');
  await page.clock.runFor(SETTLED);
  expect(await boxes(page)).toEqual(there);
  await press(page, 'Escape');
  await expect(trail(page)).toHaveText('One second');
});

test('Escape after a link in the tour moves out, instead of back along the link', async ({ page }) => {
  await open(page, 'swedish-pancakes');
  await button(page).click();
  await page.clock.runFor(15_500);
  await expect(trail(page)).toHaveText(/Make the batter$/);
  await press(page, 'Escape');
  await expect(status(page)).toHaveText(/^Make the batter: Flour/);
  await expect(status(page)).not.toHaveText(/Escape returns/);
  await press(page, 'Escape');
  await expect(trail(page)).toHaveText('Swedish pancakes');
});

test('moving the mouse neither stops nor steers the tour', async ({ page }) => {
  await open(page);
  await button(page).click();
  await page.clock.runFor(LONG);
  await button(page).click();
  const undisturbed: string[][] = [];
  for (let i = 0; i < 20; i++) {
    await page.clock.runFor(1000);
    undisturbed.push(await boxes(page));
  }
  await page.clock.runFor(LONG);
  await button(page).click();
  for (const [i, expected] of undisturbed.entries()) {
    await page.mouse.move(500 + i * 10, 150 + i * 25);
    await page.clock.runFor(1000);
    expect(await boxes(page), `after ${i + 1} s`).toEqual(expected);
  }
});

const endings: Record<string, (page: Page) => Promise<void>> = {
  'a whole tour': (page) => page.clock.runFor(LONG),
  'a tour stopped halfway': async (page) => {
    await page.clock.runFor(MOMENTS['travelling along the link']);
    await press(page, 'Escape');
    await page.clock.runFor(SETTLED);
    // Out to the whole topic, wherever that was.
    await press(page, 'Escape', 'Escape', 'Escape');
    await page.clock.runFor(SETTLED);
  },
};
for (const [name, finish] of Object.entries(endings)) {
  test(`the keys, a pinch, a click and Feel work after ${name}`, async ({ page }) => {
    await open(page);
    await button(page).click();
    await finish(page);
    await expect(trail(page)).toHaveText('One second');

    await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown');
    await page.clock.runFor(SETTLED);
    await expect(focused(page)).toHaveAttribute('data-id', '0.1');
    await press(page, 'Enter');
    await expect(trail(page)).toHaveText(/Blink$/);
    await press(page, 'Escape');
    await page.clock.runFor(SETTLED);

    const [x, y] = await middle(page, '[data-id="0.2"]');
    await page.mouse.move(x, y);
    await page.clock.runFor(SETTLED);
    for (let i = 0; i < 20; i++) {
      await page.locator('#stage').dispatchEvent('wheel', { deltaY: -5, ctrlKey: true, clientX: x, clientY: y });
      await page.clock.runFor(FRAME);
    }
    await page.clock.runFor(SETTLED);
    await expect(trail(page)).toHaveText(/Wingbeat$/);
    await press(page, 'Escape');
    await page.clock.runFor(SETTLED);

    await page.mouse.click(...(await middle(page, '[data-id="0.4"]')));
    await expect(trail(page)).toHaveText(/Light crosses a room$/);
    await press(page, 'Escape');

    await page.locator('summary').click();
    const slider = page.locator('#controls input').first();
    await slider.fill('30');
    expect(await page.evaluate(() => localStorage.getItem('semantic-shield.feel.3'))).toContain('"speed":');
  });
}

test('a second tour is the same as the first, also when it starts deep inside', async ({ page }) => {
  await open(page);
  await button(page).click();
  const first = await wholeTour(page);
  await press(page, 'ArrowDown', 'Enter', 'ArrowDown', 'Enter');
  await page.clock.runFor(SETTLED);
  await expect(trail(page).locator('button')).toHaveCount(2);
  await button(page).click();
  expect(await wholeTour(page)).toEqual(first);
  await expect(trail(page)).toHaveText('One second');
});

test('holding Enter on the button starts one tour', async ({ page }) => {
  await open(page);
  await button(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(button(page)).toHaveText('Stop');
});

test('a click counts at once when the last caption hands over', async ({ page }) => {
  await open(page);
  await button(page).click();
  while (!(await caption(page).textContent())?.endsWith('Your turn')) await page.clock.runFor(200);
  await page.clock.runFor(SETTLED);
  await page.mouse.click(...(await middle(page, '[data-id="0.0"]')));
  await expect(trail(page)).toHaveText(/Heartbeat$/);
});

test('a screen reader hears each caption once, and then where it is', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    const live = document.getElementById('status') as HTMLElement;
    new MutationObserver(() => heard.push(live.textContent ?? '')).observe(live, { childList: true, characterData: true, subtree: true });
  });
  await button(page).click();
  const captions = await wholeTour(page);
  expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([...captions, 'One second']);
  await expect(caption(page)).toHaveAttribute('aria-hidden', 'true');
});

test('with reduced motion it steps from place to place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await button(page).click();
  const places = new Set<string>();
  for (let time = 0; time < LONG; time += 96) {
    await page.clock.runFor(96);
    places.add((await boxes(page)).join('|'));
  }
  // One view for each place, and at most one frame caught on the way to it.
  expect(places.size).toBeGreaterThanOrEqual(5);
  expect(places.size).toBeLessThanOrEqual(12);
});

for (const topic of ['one-second', 'swedish-pancakes', 'the-general', 'this-engine']) {
  for (const [width, height] of [[1280, 800], [700, 800], [1280, 440]] as const) {
    test(`the caption of ${topic} is whole and covers nothing at ${width} x ${height} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, topic);
      await button(page).click();
      for (let time = 0; time < LONG && (await button(page).textContent()) === 'Stop'; time += 800) {
        const covered = await page.evaluate(() => {
          const text = document.querySelector('#tour-caption .tour-text') as HTMLElement;
          const area = text.getBoundingClientRect();
          const others = [...document.querySelectorAll('.card[data-shown="true"], .link-tags[data-shown="true"] .link, header > *')];
          const hits = others
            .filter((other) => {
              const box = other.getBoundingClientRect();
              return box.left < area.right && box.right > area.left && box.top < area.bottom && box.bottom > area.top;
            })
            .map((other) => other.textContent);
          if (area.top < 0 || area.bottom > innerHeight || text.scrollWidth > text.clientWidth) hits.push('cut off');
          return hits;
        });
        expect(covered, `after ${time} ms`).toEqual([]);
        await page.clock.runFor(800);
      }
    });
  }
}

test('criterion 1 holds during a tour', async ({ page }, info) => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  test.setTimeout(60_000);
  await page.goto('/');
  await button(page).click();
  const { frames, heights } = await page.evaluate(
    () =>
      new Promise<{ frames: number[]; heights: number }>((resolve) => {
        const card = document.querySelector('[data-id="0.3"]') as HTMLElement;
        const frames: number[] = [];
        const heights = new Set<number>();
        let last = performance.now();
        const watch = (now: number): void => {
          frames.push(now - last);
          last = now;
          heights.add(Math.round(card.getBoundingClientRect().height));
          if (document.body.hasAttribute('data-touring')) requestAnimationFrame(watch);
          else resolve({ frames: frames.slice(1), heights: heights.size });
        };
        requestAnimationFrame(watch);
      }),
  );
  frames.sort((a, b) => a - b);
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  const result = `tour: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${frames.at(-1)?.toFixed(1)}`;
  info.annotations.push({ type: 'frames', description: result });
  console.log(result);
  expect(heights, 'the cards really were moving').toBeGreaterThan(50);
  expect(quick).toBeGreaterThanOrEqual(0.95);
});
