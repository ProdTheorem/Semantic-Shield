import { expect, test, type Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const names = (page: Page) => page.locator('.link-tags[data-shown="true"] .link');
const reasons = (page: Page) => page.locator('.link-tags[data-shown="true"] .link-why');

/** From the topic to the butter, inside the ingredients. */
const toButter = async (page: Page): Promise<void> => {
  await page.goto('/?topic=swedish-pancakes&view=list');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await expect(page.locator('.card[data-focus="true"] .card-title').first()).toHaveText('Butter');
};

/** The same place with every move instant. */
test.describe('reasons beside the cards', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('show under the name, on the way there and on the way back', async ({ page }) => {
    await toButter(page);
    await expect(reasons(page)).toHaveText([
      'Melted butter goes into the batter last',
      'The pan is ready when the butter stops foaming',
    ]);
    const there = page.getByRole('button', {
      name: 'Go to Eggs and melted butter. Melted butter goes into the batter last',
    });
    await there.click();
    await expect(reasons(page)).toHaveText(['Melted butter goes into the batter last']);
    await expect(
      page.getByRole('button', { name: 'Linked from Butter. Melted butter goes into the batter last' }),
    ).toBeVisible();
  });

  /** Names that leave the window or cover each other, and whether each can still be reached. */
  const faults = (page: Page) =>
    page.evaluate(() => {
      const list = document.querySelector('.link-tags[data-shown="true"]');
      if (!list) return [];
      const stage = document.getElementById('stage')?.getBoundingClientRect();
      const around = list.getBoundingClientRect();
      const found: string[] = [];
      // At 720 px and narrower the names have their own place below the cards.
      const below = window.innerWidth <= 720;
      if (stage && !below && (around.top < stage.top - 1 || around.bottom > stage.bottom + 1)) found.push('the list leaves the cards');
      if (stage && below && around.top < stage.bottom - 1) found.push('the list covers the cards');
      const boxes = [...list.querySelectorAll('.link')].map((name) => ({ name, box: name.getBoundingClientRect() }));
      boxes.forEach(({ name, box }, index) => {
        const said = name.getAttribute('aria-label') ?? '';
        if (box.left < 0 || box.right > window.innerWidth) found.push(`off the side: ${said}`);
        if (name.scrollWidth > name.clientWidth + 1) found.push(`text sticks out: ${said}`);
        if (boxes[index + 1] && box.bottom > (boxes[index + 1]?.box.top ?? 0) + 0.5) found.push(`covers the next: ${said}`);
        // A list too long even without reasons scrolls, which is the only way a name may be out of it.
        const scrolls = list.scrollHeight > list.clientHeight + 1;
        if (!scrolls && box.bottom > around.bottom + 0.5) found.push(`cut off: ${said}`);
      });
      return found;
    });

  /** The longest names and reasons the file format allows, three out and several in. */
  const crowded = (backlinks: number) => {
    const long = (letter: string, length: number) => `${letter.repeat(8)} `.repeat(10).slice(0, length).trim();
    const card = (title: string, extra: object) => ({ title, summary: 'S', detail: 'D', ...extra });
    const why = long('why', 60);
    return card('Crowded', {
      children: [
        card('Hub', { key: 'hub', links: ['a', 'b', 'c'].map((to) => ({ to, why })) }),
        ...['a', 'b', 'c'].map((key) => card(long(key, 40), { key })),
        ...Array.from({ length: backlinks }, (_, i) => card(long(`${i}`, 40), { links: [{ to: 'hub', why }] })),
      ],
    });
  };

  /** Puts a topic of the test's own in the place of the recipe, as `content-errors.spec.ts` does. */
  const serve = async (page: Page, topic: object): Promise<void> => {
    await page.route('**/assets/*.js', async (route) => {
      const response = await route.fetch();
      const script = await response.text();
      // The build keeps each file as one template string, after its path.
      const body = script.replace(/(swedish-pancakes\.json":`)[^`]*`/, (_, start: string) => `${start}${JSON.stringify(topic)}\``);
      expect(body, 'the recipe was replaced').not.toBe(script);
      await route.fulfill({ response, body });
    });
  };

  for (const [width, height] of [[1280, 800], [900, 700], [640, 400], [1280, 430]] as const) {
    for (const backlinks of [1, 9]) {
      test(`${3 + backlinks} long names stay readable and apart at ${width} x ${height} px`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await serve(page, crowded(backlinks));
        await page.goto('/?topic=swedish-pancakes&view=list');
        await press(page, 'ArrowDown');
        await expect(names(page)).toHaveCount(3 + backlinks);
        expect(await faults(page)).toEqual([]);
        // Every one can be reached with the keyboard, also in a list that scrolls.
        for (let i = 0; i < 3 + backlinks; i++) {
          await press(page, 'Tab');
          await expect(names(page).nth(i)).toBeFocused();
          await expect(names(page).nth(i)).toBeInViewport({ ratio: 0.9 });
        }
      });
    }
  }

  test('keep their lines on the names when the list scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 430 });
    await serve(page, crowded(20));
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page, 'ArrowDown');
    await expect(names(page)).toHaveCount(23);
    await expect(page.locator('.link-tags[data-shown="true"]')).toHaveAttribute('data-fit', 'scroll');
    /** Lines that leave a name anywhere but level with the middle of one. */
    const astray = () =>
      page.evaluate(() => {
        const list = document.querySelector('.link-tags[data-shown="true"]') as HTMLElement;
        const around = list.getBoundingClientRect();
        const svg = document.querySelector('#links svg')?.getBoundingClientRect();
        const middles = [...list.querySelectorAll('.link')].map((name) => {
          const box = name.getBoundingClientRect();
          return Math.max(around.top, Math.min(around.bottom, box.top + box.height / 2));
        });
        const lines = [...document.querySelectorAll('.link-line[data-shown="true"]:not([marker-end])')];
        const off = (lines as SVGPathElement[]).filter((path) => {
          const y = path.getPointAtLength(path.getTotalLength()).y + (svg?.y ?? 0);
          return !middles.some((middle) => Math.abs(middle - y) < 1.5);
        });
        return { lines: lines.length, astray: off.length, scrolled: list.scrollTop };
      });
    for (let i = 0; i < 23; i++) await press(page, 'Tab');
    await expect.poll(async () => (await astray()).scrolled).toBeGreaterThan(0);
    await expect.poll(astray).toMatchObject({ lines: 23, astray: 0 });
  });

  test('give way before the names do, and come back with the room', async ({ page }) => {
    await serve(page, crowded(1));
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page, 'ArrowDown');
    await expect(reasons(page).first()).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 430 });
    await expect(reasons(page).first()).toBeHidden();
    // Still there for a screen reader and for a resting pointer.
    await expect(names(page).first()).toHaveAccessibleName(/\. why/);
    await expect(names(page).first()).toHaveAttribute('title', /^why/);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(reasons(page).first()).toBeVisible();
    await expect(names(page).first()).not.toHaveAttribute('title', /why/);
  });
});

test('the reasons make way for the card when the names would lie over it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 900, height: 700 });
  await toButter(page);
  await expect(reasons(page).first()).toBeVisible();
  await page.setViewportSize({ width: 740, height: 700 });
  await expect(reasons(page).first()).toBeHidden();
  await expect(names(page).first()).toHaveAccessibleName(/\. Melted butter/);
  await expect(names(page).first()).toHaveAttribute('title', /^Melted butter/);
  // Narrower still, the names have their own place below the cards and nothing has to give way.
  await page.setViewportSize({ width: 640, height: 700 });
  await expect(reasons(page).first()).toBeVisible();
});

/** During a journey, places where the line starts that are not the right edge of a card on screen. */
const looseEnds = (page: Page) =>
  page.evaluate(() => {
    // At rest names show, and the lines rightly start at them.
    if (document.querySelector('.link-tags[data-shown="true"]')) return { drawn: 0, loose: [] };
    const cards = [...document.querySelectorAll<HTMLElement>('.card[data-shown="true"]')].map((card) =>
      card.getBoundingClientRect(),
    );
    const svg = document.querySelector('#links svg')?.getBoundingClientRect();
    const lines = [...document.querySelectorAll<SVGPathElement>('.link-line[data-shown="true"][marker-end]')];
    const loose = lines.flatMap((path) => {
      const start = path.getPointAtLength(0);
      const x = start.x + (svg?.x ?? 0);
      const y = start.y + (svg?.y ?? 0);
      const held = cards.some((card) => Math.abs(card.right - x) < 1 && y >= card.top - 1 && y <= card.bottom + 1);
      return held ? [] : [`${Math.round(x)},${Math.round(y)}`];
    });
    return { drawn: lines.length, loose };
  });

for (const [topic, way, from] of [
  ['swedish-pancakes', ['ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown')], 'Eggs and melted butter'],
  ['one-second', [...Array<string>(4).fill('ArrowDown'), 'Enter', 'ArrowDown'], 'The heart refills'],
] as const) {
  test(`the travelling line in ${topic} always starts at a card, there and back`, async ({ page }) => {
    await page.clock.install({ time: 0 });
    await page.goto(`/?topic=${topic}&view=list`);
    await press(page, ...way);
    await page.clock.runFor(2000);
    await page.clock.pauseAt(600_000);
    const found: string[] = [];
    let drawn = 0;
    const travel = async (): Promise<void> => {
      for (let time = 0; time < 2000; time += 32) {
        await page.clock.runFor(32);
        const seen = await looseEnds(page);
        found.push(...seen.loose);
        drawn += seen.drawn;
      }
    };
    await page.getByRole('button', { name: `Go to ${from}` }).dispatchEvent('click');
    await travel();
    await press(page, 'Escape');
    await travel();
    expect(drawn, 'a line was drawn').toBeGreaterThan(10);
    expect(found).toEqual([]);
  });
}

test('the names do not make the page lay out again while the cards move', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=the-general&view=list');
  await press(page, 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown');
  await page.clock.runFor(2000);
  await page.clock.pauseAt(600_000);
  await expect(names(page)).toHaveCount(2);
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  const layouts = async (): Promise<number> => {
    const { metrics } = await session.send('Performance.getMetrics');
    return metrics.find(({ name }) => name === 'LayoutCount')?.value ?? NaN;
  };
  const before = await layouts();
  // Along the cards, in and out again, by keys: a pinch asks where the pointer is, which is a layout.
  let frames = 0;
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) {
    await press(page, key);
    for (let i = 0; i < 60; i++, frames++) await page.clock.runFor(16);
  }
  // A few are needed when the focus changes. One for every frame is what reading a size costs.
  expect((await layouts()) - before).toBeLessThan(frames / 4);
});
