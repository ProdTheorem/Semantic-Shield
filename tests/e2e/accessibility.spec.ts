import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { atRest } from './at-rest';

// Every move is instant, except where a test says otherwise.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const status = (page: Page) => page.locator('#status');
const trail = (page: Page) => page.locator('#trail');
const chosen = (page: Page) => page.locator('.card[data-focus="true"]');

/** Everything put in the live region from now on, which is what a screen reader is given to say. */
const listen = async (page: Page): Promise<() => Promise<string[]>> => {
  await page.evaluate(() => {
    const said: string[] = [];
    (window as unknown as { said: string[] }).said = said;
    const region = document.getElementById('status') as HTMLElement;
    new MutationObserver(() => said.push(region.textContent ?? '')).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  return () => page.evaluate(() => (window as unknown as { said: string[] }).said.splice(0));
};

test.describe('what a screen reader is told', () => {
  test('the keys read out a card: title, label, summary and detail, then what is inside', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    const said = await listen(page);
    await press(page, 'ArrowDown');
    expect(await said()).toEqual([
      'Heartbeat, 0.8 s. One beat takes up most of the second. At 75 beats a minute, a calm heart needs about ' +
        '0.8 seconds to squeeze, let go and fill up again',
    ]);
    // The text was just read, so opening the card only says what is new.
    await press(page, 'Enter');
    expect(await said()).toEqual(['Heartbeat, open. 3 cards inside']);
    await press(page, 'ArrowDown', 'ArrowDown');
    const [, blood = ''] = await said();
    expect(blood).toMatch(/^Blood is pushed out, 0\.3 s\. About 70 millilitres .* to the lungs/);
    expect(blood).not.toContain('Source');
    await press(page, 'Enter');
    expect(await said()).toEqual([
      expect.stringMatching(
        /^Blood is pushed out, open\. Squeezing: 0\.3 s, Refilling: 0\.5 s, Whole beat: 0\.8 s\. Source: Wikipedia, Diastole/,
      ),
    ]);
  });

  test('nothing is said twice, for a hover, or for a key that changes nothing', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'ArrowDown');
    const said = await listen(page);
    await press(page, 'ArrowUp');
    for (const id of ['0.2', '0.4', '0.1']) {
      const box = await page.locator(`[data-id="${id}"]`).boundingBox();
      await page.mouse.move(600, (box?.y ?? 0) + 5);
      await atRest(page);
    }
    await expect(chosen(page)).not.toHaveAttribute('data-id', '0.0');
    expect(await said()).toEqual([]);
    await press(page, 'ArrowDown');
    expect(await said()).toHaveLength(1);
  });

  test('a journey along a link is read out once, where it ends', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.install({ time: 0 });
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
    await page.clock.pauseAt(600_000);
    const said = await listen(page);
    await page.getByRole('button', { name: 'Go to Eggs and melted butter' }).dispatchEvent('click');
    await page.clock.runFor(48);
    expect(await said()).toEqual([]);
    await page.clock.runFor(3000);
    expect(await said()).toEqual([
      expect.stringMatching(/^Make the batter: Eggs and melted butter[,.] .+Escape returns to Butter$/),
    ]);
  });

  test('cards out of sight or behind the open one are not in the accessibility tree', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
    await atRest(page);
    const tree = await page.locator('#stage').ariaSnapshot();
    expect(tree).toContain('Blood is pushed out');
    expect(tree).toContain('Refilling');
    expect(tree).toContain('Source: Wikipedia, Diastole');
    for (const other of ['Five things that fit', 'One beat takes up', 'The valves close', 'Blink']) {
      expect(tree).not.toContain(other);
    }
    // They are back when you are.
    await press(page, 'Escape', 'Escape');
    await atRest(page);
    const list = await page.locator('#stage').ariaSnapshot();
    expect(list).toContain('Five things that fit');
    expect(list).toContain('Blink');
  });

  test('icons and link counts have words, tiny charts stay silent', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    const tree = await page.locator('#stage').ariaSnapshot();
    expect(tree).toContain('img "moment"');
    expect(tree).toContain('img "linked from 1"');
    expect(tree).not.toMatch(/[→←]\d/);
    await expect(page.locator('.card-spark:not([aria-hidden="true"])')).toHaveCount(0);
  });
});

interface Problem {
  what: string;
  text: string | null;
}

/** Text that is off the page, cut off by its card, or lying on other text, plus sideways scrolling. */
const unreadable = (page: Page) =>
  page.evaluate(() => {
    const problems: Problem[] = [];
    const wide = Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
      document.getElementById('app')?.scrollWidth ?? 0,
    );
    if (wide > innerWidth) problems.push({ what: `page is ${wide} px wide`, text: '' });

    // The cards you are inside are covered, and only the open one still shows its text.
    const trail = document.querySelectorAll('#trail > button, #trail > [aria-current]').length;
    const open = [...document.querySelectorAll<HTMLElement>('.card[data-shown="true"]')];
    const covered = (card: HTMLElement): boolean =>
      (card.dataset.id ?? '').split('.').length < trail && open.some((other) => other.dataset.id?.startsWith(`${card.dataset.id}.`));

    const texts: { element: Element; area: DOMRect }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (!element || !node.textContent?.trim() || element.closest('.sr-only, script, option, details > div')) continue;
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const card = element.closest<HTMLElement>('.card');
      if (card && covered(card)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        // In the path, names of the cards around you are shortened with an ellipsis.
        const end = element.matches('#trail button') ? element.getBoundingClientRect().right : Infinity;
        const area = new DOMRect(line.x, line.y, Math.min(line.right, end) - line.x, line.height);
        if (area.width <= 0) continue;
        const text = node.textContent;
        if (area.left < -0.5 || area.right > innerWidth + 0.5) problems.push({ what: 'off the page', text });
        const edge = card?.getBoundingClientRect();
        if (edge && (area.right > edge.right + 0.5 || area.bottom > edge.bottom + 3 || area.top < edge.top - 3)) {
          problems.push({ what: 'cut off by its card', text });
        }
        // Whatever lies over text hides it, also where it has no text of its own.
        const over = [...document.querySelectorAll<HTMLElement>('.link-tags[data-shown="true"] .link')];
        if (card) over.push(...open.filter((other) => other.dataset.id?.startsWith(`${card.dataset.id}.`)));
        for (const other of over) {
          if (other.contains(element)) continue;
          const box = other.getBoundingClientRect();
          const width = Math.min(area.right, box.right) - Math.max(area.left, box.left);
          const height = Math.min(area.bottom, box.bottom) - Math.max(area.top, box.top);
          if (width > 1 && height > 1) problems.push({ what: `is hidden by "${other.ariaLabel ?? other.dataset.id}"`, text });
        }
        texts.push({ element, area });
      }
    }
    // Lines are closer together than letters are high, so a few px of overlap mean nothing.
    texts.forEach((a, index) => {
      for (const b of texts.slice(index + 1)) {
        if (a.element === b.element) continue;
        const width = Math.min(a.area.right, b.area.right) - Math.max(a.area.left, b.area.left);
        const height = Math.min(a.area.bottom, b.area.bottom) - Math.max(a.area.top, b.area.top);
        if (width > 1 && height > 4) problems.push({ what: `lies on "${b.element.textContent}"`, text: a.element.textContent });
      }
    });
    return problems;
  });

const topics = readdirSync('content').map((file) => file.replace('.json', ''));
// 1280 px wide windows at 400%, 300% and 200% browser zoom, and a narrow but high one.
const windows = [
  ...topics.map((topic) => [topic, 320, 256] as const),
  ['the-general', 427, 267],
  ['the-general', 640, 400],
  ['swedish-pancakes', 320, 640],
  // Where text was found hidden or cut off, and both sides of the widths where the page changes.
  ['the-general', 390, 800],
  ['the-general', 640, 800],
  ['the-general', 721, 800],
  ['the-general', 900, 800],
  ['the-general', 964, 800],
] as const;

test.describe('reflow', () => {
  for (const [topic, width, height] of windows) {
    test(`everything in ${topic} can be read and reached at ${width} x ${height} px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      await page.goto(`/?topic=${topic}&view=list`);
      const all = await page.$$eval('.card', (cards) =>
        cards.map((card) => ({
          id: (card as HTMLElement).dataset.id ?? '',
          facts: card.querySelector('.card-facts')?.textContent ?? '',
        })),
      );
      const problems: string[] = [];
      const check = async (place: string): Promise<void> => {
        await atRest(page);
        for (const { what, text } of await unreadable(page)) problems.push(`${place}: "${text}" ${what}`);
        const start = await chosen(page).evaluate((card) => card.getBoundingClientRect().top);
        // At least the title row has to be there without scrolling.
        if (start < -0.5 || start + 32 > height) problems.push(`${place}: the card starts at ${start} px`);
      };
      let seen = 0;
      const visit = async (id: string): Promise<void> => {
        for (const { id: child, facts } of all.filter((card) => card.id.replace(/\.\d+$/, '') === id && card.id !== id)) {
          await press(page, 'ArrowDown');
          await expect(chosen(page)).toHaveAttribute('data-id', child);
          await check(child);
          await press(page, 'Enter');
          await check(`inside ${child}`);
          for (const part of ['.card-summary', '.card-detail', ...(facts === '' ? [] : ['.card-facts'])]) {
            const opacity = await page.locator(`[data-id="${child}"] ${part}`).evaluate((text) => getComputedStyle(text).opacity);
            if (opacity !== '1') problems.push(`inside ${child}: ${part} is not shown`);
          }
          seen++;
          await visit(child);
          await press(page, 'Escape');
        }
      };
      await visit('0');
      expect(seen).toBe(all.length - 1);
      expect([...new Set(problems)]).toEqual([]);
    });
  }

  test('text is measured when the width changes, never during a zoom', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?topic=the-general&view=list');
    await page.evaluate(() => {
      const count = window as unknown as { measured: number };
      count.measured = 0;
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes) for (const node of addedNodes) count.measured += Number((node as Element).className === 'ruler');
      }).observe(document.getElementById('stage') as HTMLElement, { childList: true });
    });
    const measured = () => page.evaluate(() => (window as unknown as { measured: number }).measured);
    await press(page, 'ArrowDown', 'Enter');
    await expect(page.locator('[data-id="0.0"]')).toHaveCSS('height', '712px');
    expect(await measured()).toBe(0);
    await page.setViewportSize({ width: 640, height: 800 });
    await expect.poll(measured).toBe(1);
    // From 801 to 1280 px the cards keep their width, but the text column gets wider.
    await page.setViewportSize({ width: 801, height: 800 });
    await expect.poll(measured).toBe(2);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(measured).toBe(3);
  });

  test('a normal window keeps its usual sizes', async ({ page }) => {
    await page.goto('/?topic=the-general&view=list');
    const sizes = await page.evaluate(() => ({
      text: document.querySelector<HTMLElement>('.card-body')?.offsetWidth,
      stage: document.getElementById('stage')?.offsetHeight,
      title: document.getElementById('stage')?.style.getPropertyValue('--title-extra'),
    }));
    expect(sizes).toEqual({ text: 600, stage: 712, title: '0px' });
  });

  test('links and every control can be used at 320 x 256 px, and the keys still work after each', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
    const keysWork = async (after: string): Promise<void> => {
      const before = await chosen(page).getAttribute('data-id');
      await press(page, 'ArrowUp');
      await expect(chosen(page), after).not.toHaveAttribute('data-id', before ?? '');
      await press(page, 'ArrowDown');
      await expect(chosen(page), after).toHaveAttribute('data-id', before ?? '');
    };
    await page.getByRole('button', { name: 'Go to Eggs and melted butter' }).click();
    await expect(status(page)).toHaveText(/Escape returns to Butter$/);
    // The pointer now rests over the page while it scrolls, which must not choose another card.
    await atRest(page);
    await expect(chosen(page).locator('.card-title')).toHaveText('Eggs and melted butter');
    await press(page, 'Escape');
    await expect(chosen(page).locator('.card-title')).toHaveText('Butter');
    await keysWork('a link');

    await page.locator('summary').click();
    const panel = page.locator('#controls');
    const box = await panel.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.locator('summary').click();
    await keysWork('Feel');
    await page.getByRole('radio', { name: 'Bone' }).click();
    await keysWork('a palette');
    await page.getByRole('button', { name: 'Debug' }).click();
    await keysWork('Debug');
    await page.getByRole('button', { name: 'Debug' }).click();
    await trail(page).getByRole('button', { name: 'Swedish pancakes' }).click();
    await expect(trail(page).getByRole('button')).toHaveCount(0);
    await press(page, 'Enter');
    await expect(trail(page).getByRole('button')).toHaveCount(1);
  });
});

test.describe('the keyboard in the path', () => {
  const held = (page: Page) => page.evaluate(() => document.activeElement?.textContent);

  test('going back leaves the keyboard on the card you went to', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'Enter', 'Enter');
    await trail(page).getByRole('button', { name: 'Heartbeat' }).focus();
    await press(page, 'Enter');
    await expect(trail(page).locator('[aria-current]')).toBeFocused();
    expect(await held(page)).toBe('Heartbeat');
    // The path before it, then what comes after the path.
    await press(page, 'Shift+Tab');
    await expect(trail(page).getByRole('button', { name: 'One second' })).toBeFocused();
    await press(page, 'Tab');
    await expect(page.locator('#view button').first()).toBeFocused();
  });

  test('every key still moves the cards from there, and the keyboard stays in the path', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'Enter', 'Enter');
    await trail(page).getByRole('button', { name: 'One second' }).focus();
    await press(page, 'Enter');
    expect(await held(page)).toBe('One second');
    await press(page, 'ArrowDown');
    await expect(chosen(page)).toHaveAttribute('data-id', '0.1');
    await press(page, 'Enter');
    await expect(trail(page)).toHaveText(/Blink$/);
    expect(await held(page)).toBe('One second');
    await press(page, 'ArrowRight');
    await trail(page).getByRole('button', { name: 'Blink' }).focus();
    await press(page, 'Escape', 'Escape');
    // The card it was on is no longer in the path.
    expect(await held(page)).toBe('One second');
    await press(page, 'd');
    await expect(page.locator('#finder input')).toHaveValue('d');
  });

  test('Tab is only suggested where it leads to the linked cards', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'Enter', 'Enter');
    await trail(page).getByRole('button', { name: 'Heartbeat' }).focus();
    await press(page, 'Enter');
    await expect(status(page)).toHaveText(/1 linked card$/);
  });

  test('a click in the path does not hold the keyboard', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'Enter');
    await trail(page).getByRole('button', { name: 'One second' }).click();
    await press(page, 'Tab');
    await expect(trail(page).locator('[aria-current]')).not.toBeFocused();
  });
});

for (const palette of ['Amber', 'Infrared', 'Bone']) {
  test(`small parts have enough contrast in ${palette}`, async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await page.getByRole('radio', { name: palette }).click();
    const measure = () =>
      page.evaluate(() => {
        const light = (colour: string): number => {
          const [r = 0, g = 0, b = 0] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
            const value = Number(part) / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (a: string, b: string): number => {
          const [low = 0, high = 0] = [light(a), light(b)].sort((x, y) => x - y);
          return (high + 0.05) / (low + 0.05);
        };
        const lowest: Record<string, number> = {};
        const note = (name: string, value: number): void => {
          lowest[name] = Math.min(lowest[name] ?? Infinity, Math.round(value * 100) / 100);
        };
        for (const card of document.querySelectorAll('.card[data-shown="true"]')) {
          const behind = getComputedStyle(card).backgroundColor;
          for (const [name, property] of [
            ['icon', 'stroke'],
            ['spark-bar:not([data-missing])', 'backgroundColor'],
            ['spark-bar[data-missing]', 'backgroundColor'],
            ['links', 'color'],
            ['measure-name', 'color'],
            ['measure-label', 'color'],
            ['source', 'color'],
          ] as const) {
            for (const part of card.querySelectorAll(`.card-${name}`)) note(name, ratio(getComputedStyle(part)[property], behind));
          }
          for (const bar of card.querySelectorAll('.card-measure-bar')) {
            const fill = getComputedStyle(bar, '::before').backgroundColor;
            const track = getComputedStyle(bar).backgroundImage.match(/rgb\([^)]*\)/)?.[0] ?? '';
            note('measure fill on card', ratio(fill, behind));
            note('measure fill on track', ratio(fill, track));
          }
        }
        return lowest;
      });
    const found: Record<string, number> = {};
    for (const key of ['', 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter']) {
      if (key) await press(page, key);
      await atRest(page);
      for (const [name, value] of Object.entries(await measure())) found[name] = Math.min(found[name] ?? Infinity, value);
    }
    console.log(palette, JSON.stringify(found));
    expect(Object.keys(found)).toHaveLength(9);
    for (const [name, value] of Object.entries(found)) {
      const isText = /^(links|measure-name|measure-label|source)$/.test(name);
      expect(value, name).toBeGreaterThanOrEqual(isText ? 4.5 : 3);
    }
  });
}

test('everything that can be operated is at least 24 px and shows when the keyboard is on it', async ({ page }) => {
  await page.goto('/?topic=swedish-pancakes&view=list');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await page.locator('summary').click();
  const problems: string[] = [];
  const visited = new Set<string>();
  for (let step = 0; step < 20; step++) {
    await press(page, 'Tab');
    const seen = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      if (element === document.body) return undefined;
      const { width, height } = element.getBoundingClientRect();
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      const name = element.ariaLabel ?? element.closest('label')?.querySelector('span')?.textContent ?? element.textContent;
      return { name: `${element.tagName} ${name}`, width, height, ring: outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2 };
    });
    if (!seen) continue;
    visited.add(seen.name);
    if (seen.width < 24 || seen.height < 24) problems.push(`${seen.name} is ${seen.width} x ${seen.height}`);
    if (!seen.ring) problems.push(`${seen.name} shows no ring`);
  }
  // Two links, the path, topic, palette, Feel with four sliders and Reset, and Debug.
  expect(visited.size).toBeGreaterThanOrEqual(11);
  expect([...new Set(problems)]).toEqual([]);
});
