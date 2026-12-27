import { expect, test, type Page } from '@playwright/test';
import { atRest } from './at-rest';

// Reduced motion makes every move instant, so this can visit every card quickly.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** What is wrong with the chart of one card, if it shows. */
const inspect = (page: Page, id: string) =>
  page.locator(`[data-id="${id}"]`).evaluate((card) => {
    const chart = card.querySelector('.card-radar');
    if (!chart) return undefined;
    const shown = getComputedStyle(chart).visibility === 'visible';
    const wrong: string[] = [];
    if (!shown) return { shown, wrong };
    const boxOf = (element: Element) => element.getBoundingClientRect();
    const [edge, box, svg] = [boxOf(card), boxOf(chart), boxOf(chart.querySelector('svg') as Element)];
    if (box.bottom > edge.bottom + 0.5 || box.right > edge.right + 0.5 || box.left < edge.left - 0.5) {
      wrong.push('outside its card');
    }
    for (const name of chart.querySelectorAll('.radar-name')) {
      const at = boxOf(name);
      if (at.left < svg.left || at.right > svg.right || at.top < svg.top || at.bottom > svg.bottom) {
        wrong.push(`name cut off: ${name.textContent}`);
      }
    }
    // Other text of this card, and the cards inside it.
    const others = [...card.querySelectorAll('.card-summary, .card-detail, .card-measure, .card-source, .card-figure')];
    const prefix = `${(card as HTMLElement).dataset.id}.`;
    others.push(...document.querySelectorAll(`.card[data-shown="true"][data-id^="${prefix}"]`));
    for (const other of others) {
      if (getComputedStyle(other).opacity !== '1' || getComputedStyle(other.closest('.card-facts') ?? other).opacity !== '1') continue;
      const at = boxOf(other);
      if (at.top < box.bottom - 0.5 && at.bottom > box.top + 0.5 && at.left < box.right && at.right > box.left) {
        wrong.push(`overlaps ${other.className}`);
      }
    }
    return { shown, wrong };
  });

/** Opens every card in turn and reports on each scored one. */
async function visitAll(page: Page, check: (id: string, found: { shown: boolean; wrong: string[] }) => void) {
  await page.goto('/?topic=this-engine&view=list');
  const all = await page.$$eval('.card', (cards) =>
    cards.map((card) => ({ id: (card as HTMLElement).dataset.id ?? '', scored: card.querySelector('.card-radar') !== null })),
  );
  const ids = all.map(({ id }) => id);
  /** Whether there is a chart in a card or anywhere inside it. The rest does not have to be opened. */
  const leads = (id: string): boolean => all.some((card) => card.scored && `${card.id}.`.startsWith(`${id}.`));
  const press = async (key: string) => {
    await page.keyboard.press(key);
    await atRest(page);
  };
  const visit = async (id: string): Promise<void> => {
    for (const child of ids.filter((other) => other !== id && other.replace(/\.\d+$/, '') === id)) {
      await press('ArrowDown');
      if (!leads(child)) continue;
      await press('Enter');
      const found = await inspect(page, child);
      if (found) check(child, found);
      await visit(child);
      await press('Escape');
    }
  };
  await visit('0');
}

// The first is large enough for the card with the most inner cards, the others are ordinary or small.
for (const [width, height, expected] of [
  [1280, 1100, 'all'], [1280, 800, 'some'], [760, 900, 'some'], [759, 900, 'none'], [640, 900, 'none'], [1280, 430, 'none'], [640, 400, 'none'],
] as const) {
  test(`${expected} scored cards show a whole chart at ${width} x ${height} px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    const problems: string[] = [];
    let shown = 0;
    let hidden = 0;
    await visitAll(page, (id, found) => {
      if (found.shown) shown++;
      else hidden++;
      problems.push(...found.wrong.map((wrong) => `${id}: ${wrong}`));
    });
    expect(problems).toEqual([]);
    expect(shown + hidden).toBeGreaterThan(10);
    if (expected === 'all') expect(hidden).toBe(0);
    if (expected === 'some') expect(shown).toBeGreaterThan(0);
    if (expected === 'none') expect(shown).toBe(0);
  });
}

test('the chart reads out every dimension, and a topic without them has none', async ({ page }) => {
  await page.goto('/?topic=this-engine&view=list');
  const chart = (file: string) => page.locator(`.card-radar svg[aria-label^="Radar chart. ${file}:"]`);
  await expect(chart('main.ts'), 'no file is really like this one').not.toHaveAttribute('aria-label', /Most similar/);
  await expect(chart('sky.ts')).toHaveAttribute(
    'aria-label',
    /Length \d+%, Imports \d+%, Used by \d+%, Functions \d+%, Tests \d+%\..*Most similar, .*Measured/,
  );
  await page.goto('/?topic=one-second&view=list');
  await expect(page.locator('.card-radar')).toHaveCount(0);
});
