import { expect, test, type Page } from '@playwright/test';

const card = (page: Page, id: string) => page.locator(`[data-id="${id}"]`);
const part = (page: Page, id: string, name: string) => card(page, id).locator(`:scope > :is(.card-head, .card-body) > ${name}`);

test('a closed card shows its kind, a tiny chart and its links', async ({ page }) => {
  await page.goto('/?topic=one-second&view=list');
  await expect(part(page, '0.1', '.card-icon')).toBeVisible();
  // Blink: 0.1 s, 0.2 s, and one inner card without a number.
  await expect(part(page, '0.1', '.card-spark').locator('.card-spark-bar')).toHaveCount(3);
  await expect(part(page, '0.1', '.card-spark').locator('[data-missing]')).toHaveCount(1);
  await expect(part(page, '0.2', '.card-links')).toHaveText('←1');
});

test('measured lines never lie over other text while a card grows and shrinks', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=one-second&view=list');
  await page.clock.runFor(500);
  await page.clock.pauseAt(600_000);
  const overlaps: string[] = [];
  let seen = 0;
  const watch = async (): Promise<void> => {
    for (let frame = 0; frame < 40; frame++) {
      await page.clock.runFor(16);
      const { shown, over } = await card(page, '0.0.1').evaluate((element) => {
        const boxOf = (name: string) => element.querySelector(name)?.getBoundingClientRect();
        const [facts, detail, figure] = ['.card-facts', '.card-detail', '.card-figure'].map(boxOf);
        const shown = (element as HTMLElement).dataset.facts === 'true';
        if (!facts || !detail || !figure) return { shown, over: ['missing part'] };
        const over = [];
        if (detail.bottom > facts.top + 0.5) over.push('detail');
        if (facts.bottom > figure.top + 0.5) over.push('figure');
        return { shown, over: shown ? over : [] };
      });
      seen += Number(shown);
      overlaps.push(...over);
    }
  };
  for (const key of ['ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
  await watch();
  await expect(card(page, '0.0.1')).toHaveAttribute('data-facts', 'true');
  await expect(part(page, '0.0.1', '.card-facts').locator('.card-source')).toHaveText('Source: Wikipedia, Diastole');
  // Back in the list it is still open, until its neighbour gets the focus.
  await page.keyboard.press('Escape');
  await watch();
  await page.keyboard.press('ArrowUp');
  await watch();
  await expect(card(page, '0.0.1')).not.toHaveAttribute('data-facts', 'true');
  expect(seen, 'the lines really were showing').toBeGreaterThan(10);
  expect(overlaps).toEqual([]);
});
