import { expect, test, type Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const focused = (page: Page) => page.locator('.card[data-focus="true"] .card-title').first();

test.describe('at rest', () => {
  // Every move is instant.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  const longName = (level: number) => `Level ${level} has a name as long as they get`.padEnd(40, 'x').slice(0, 40);

  for (const width of [1280, 700]) {
    for (const levels of [3, 4]) {
      test(`the path keeps the card you are in readable, ${levels} levels at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/?topic=swedish-pancakes&view=list');
        await press(page, 'ArrowDown', 'ArrowDown', ...Array<string>(levels - 1).fill('Enter'));
        const trail = page.locator('#trail');
        const crumbs = trail.locator('button, [aria-current]');
        await expect(crumbs).toHaveCount(levels);
        // Longer names than the topics here have, as other topics may.
        await crumbs.evaluateAll(
          (all, names) => all.forEach((crumb, level) => (crumb.textContent = names[level] ?? '')),
          Array.from({ length: levels }, (_, level) => longName(level)),
        );

        const seen = await trail.evaluate((host) => {
          const space = host.getBoundingClientRect();
          return [...host.querySelectorAll<HTMLElement>('button, [aria-current]')].map((crumb) => {
            const { left, right, top, bottom, width } = crumb.getBoundingClientRect();
            return {
              inside: left >= space.left - 0.5 && right <= space.right + 0.5,
              whole: crumb.scrollWidth <= crumb.clientWidth && crumb.scrollHeight <= crumb.clientHeight + 1,
              width,
              onTop: document.elementFromPoint((left + right) / 2, (top + bottom) / 2) === crumb,
              height: bottom - top,
            };
          });
        });
        const current = seen[levels - 1];
        expect(current, 'the card you are in').toMatchObject({ inside: true, whole: true, onTop: true });
        expect(current?.height, 'fits in the header').toBeLessThanOrEqual(48);
        for (const [level, outer] of seen.slice(0, -1).entries()) {
          expect(outer, `level ${level}`).toMatchObject({ inside: true, onTop: true });
          expect(outer.width, `level ${level} can be hit`).toBeGreaterThanOrEqual(24);
          await expect(trail.getByRole('button', { name: longName(level), exact: true })).toBeVisible();
        }
        await trail.getByRole('button', { name: longName(0), exact: true }).click();
        await expect(crumbs).toHaveCount(1);
      });
    }
  }

  test('link names follow at once when the window gets narrower', async ({ page }) => {
    await page.goto('/?topic=swedish-pancakes&view=list');
    await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
    await expect(focused(page)).toHaveText('Butter');
    const names = page.locator('.link-tags[data-shown="true"] .link');
    await expect(names).toHaveCount(2);
    // Until the cards are at rest, a later frame would draw the names again anyway.
    await page.evaluate(async () => {
      for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);
    });
    // Narrow enough to move the names, without changing the size of the cards.
    await page.setViewportSize({ width: 900, height: 800 });
    await expect
      .poll(() => names.evaluateAll((all) => Math.max(...all.map((name) => name.getBoundingClientRect().right))))
      .toBeLessThanOrEqual(900);
    // The lines still end at the names.
    const gap = await page.evaluate(() => {
      const name = document.querySelector('.link-tags[data-shown="true"] .link') as HTMLElement;
      const host = document.getElementById('links') as HTMLElement;
      const x = name.getBoundingClientRect().left - host.getBoundingClientRect().left;
      const ends = [...host.querySelectorAll<SVGPathElement>('.link-line[data-shown="true"]:not([marker-end])')];
      return Math.max(...ends.map((path) => Math.abs(path.getPointAtLength(path.getTotalLength()).x - x)));
    });
    expect(gap).toBeLessThan(1);
  });

  const cursorAt = async (page: Page, x: number, y: number) => {
    await page.mouse.move(x, y);
    return () =>
      page.evaluate(([px, py]) => {
        const under = document.elementFromPoint(px, py);
        return under ? getComputedStyle(under).cursor : 'nothing there';
      }, [x, y] as const);
  };
  const middleOf = async (page: Page, selector: string) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`Nothing at ${selector}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y };
  };

  test('the cursor promises a zoom only where a click gives one', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    const stage = await middleOf(page, '#stage');
    const first = await middleOf(page, '[data-id="0.0"]');
    // Above the first inner card is the text of the card you are in.
    await expect.poll(await cursorAt(page, stage.x, stage.top + 20)).toBe('default');
    await expect.poll(await cursorAt(page, first.x, first.y)).toBe('zoom-in');
  });

  test('the deepest card has no zoom cursor, also when the pointer rests', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    const stage = await middleOf(page, '#stage');
    const cursor = await cursorAt(page, stage.x, stage.y);
    await press(page, 'Enter', 'Enter');
    await expect(page.locator('#trail button')).toHaveCount(2);
    await expect.poll(cursor).toBe('default');
    await press(page, 'Escape', 'Escape');
    await expect.poll(cursor).toBe('zoom-in');
  });
});

test.describe('the large number', () => {
  /** How many pixels of the number lie on other text of its card. Text that cannot be seen is left out. */
  const overlap = `(card, seenOnly) => {
    const edge = card.getBoundingClientRect();
    const clipped = (element) => {
      const r = element.getBoundingClientRect();
      return { left: Math.max(r.left, edge.left), right: Math.min(r.right, edge.right),
        top: Math.max(r.top, edge.top), bottom: Math.min(r.bottom, edge.bottom) };
    };
    const seen = (element) => !seenOnly || Number(getComputedStyle(element).opacity) > 0.02;
    const figure = card.querySelector('.card-figure');
    if (!figure || !seen(figure)) return 0;
    const a = clipped(figure);
    if (a.bottom <= a.top) return 0;
    return Math.max(0, ...[...card.querySelectorAll('.card-title, .card-label, .card-summary, .card-detail')]
      .filter(seen)
      .map((text) => {
        const b = clipped(text);
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return width > 0 && height > 0 ? height : 0;
      }));
  }`;

  for (const [width, height] of [[1280, 800], [700, 800], [640, 400]] as const) {
    test(`never lies on text, whatever the height of its card, at ${width} x ${height} px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await page.goto('/?topic=one-second&view=list');
      await press(page, 'Enter', 'Enter');
      await expect(page.locator('.card[data-focus="true"]')).toHaveAttribute('data-detail', '3');
      const worst = await page.evaluate((source) => {
        const measure = eval(source) as (card: Element, seenOnly: boolean) => number;
        const found: string[] = [];
        for (const card of document.querySelectorAll<HTMLElement>('.card')) {
          if (!card.querySelector('.card-figure')) continue;
          card.style.width = '752px';
          for (let tall = 600; tall >= 0; tall -= 4) {
            card.style.height = `${tall}px`;
            const by = measure(card, false);
            if (by > 0.5) found.push(`${card.dataset.id} at ${tall} px: ${by}`);
          }
        }
        return found;
      }, overlap);
      expect(worst).toEqual([]);
    });
  }

  test('never lies on text during a fast zoom out', async ({ page }) => {
    await page.goto('/?topic=one-second&view=list');
    await press(page, 'Enter', 'Enter');
    const leaf = page.locator('.card[data-focus="true"]');
    await expect(leaf).toHaveAttribute('data-detail', '3');
    await expect(leaf.locator('.card-figure')).toHaveCSS('opacity', '1');

    // Watching starts before the first key press, and on the card named here. Both in one unawaited
    // call, a busy machine could answer the keys first and watch a card that never gets small.
    const id = await leaf.getAttribute('data-id');
    await page.evaluate(([source, id]) => {
      const measure = eval(source) as (card: Element, seenOnly: boolean) => number;
      const card = document.querySelector(`.card[data-id="${id}"]`) as HTMLElement;
      const watching = new Promise<{ worst: number; heights: number[] }>((resolve) => {
        let worst = 0;
        const heights: number[] = [];
        let still = 0;
        const watch = (): void => {
          worst = Math.max(worst, measure(card, true));
          heights.push(card.getBoundingClientRect().height);
          // Until the card has shrunk and come to rest.
          const [before = 0, now = 0] = heights.length > 1 ? heights.slice(-2) : [0, ...heights];
          still = now < 300 && Math.abs(now - before) < 0.5 ? still + 1 : 0;
          if (still < 10) requestAnimationFrame(watch);
          else resolve({ worst, heights });
        };
        requestAnimationFrame(watch);
      });
      Object.assign(window, { watching });
    }, [overlap, id] as const);
    await press(page, 'Escape', 'Escape');
    const { worst, heights } = await page.evaluate(
      () => (window as unknown as { watching: Promise<{ worst: number; heights: number[] }> }).watching,
    );
    expect(heights[0], 'watched from before it shrank').toBeGreaterThan(300);
    expect(heights.length, 'the card shrank over several frames').toBeGreaterThan(5);
    expect(worst).toBeLessThanOrEqual(0.5);
  });
});
