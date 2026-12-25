import { expect, test, type Page } from '@playwright/test';

/** Pinches at a point, as each browser reports it. Returns for each event whether the page was kept from zooming. */
const pinchAt = (page: Page, browser: string, x: number, y: number) =>
  page.evaluate(
    ([name, clientX, clientY]) => {
      const target = document.elementFromPoint(clientX, clientY) ?? document.body;
      const options = { bubbles: true, cancelable: true, clientX, clientY };
      const events =
        name === 'Safari'
          ? [['gesturestart', 1], ['gesturechange', 1.5], ['gesturechange', 2], ['gestureend', 2]].map(([type, scale]) =>
              Object.assign(new Event(String(type), options), { scale, clientX, clientY }),
            )
          : Array.from({ length: 14 }, () => new WheelEvent('wheel', { ...options, ctrlKey: true, deltaY: -5 }));
      return events.map((event) => !target.dispatchEvent(event));
    },
    [browser, x, y] as const,
  );

const trail = (page: Page) => page.locator('#trail').textContent();

for (const browser of ['Chrome', 'Safari']) {
  for (const width of [1280, 900]) {
    test(`${browser}: a pinch controls the cards only on and beside them, ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/?topic=one-second&view=list');
      const stage = await page.locator('#stage').boundingBox();
      if (!stage) throw new Error('No stage');
      const middle = stage.y + stage.height / 2;
      const right = stage.x + stage.width;
      const start = await trail(page);

      const outside = {
        header: [stage.x + 200, stage.y - 20],
        footer: [stage.x + 200, stage.y + stage.height + 20],
        'left margin': [stage.x - 10, middle],
      } as const;
      for (const [place, [x, y]] of Object.entries(outside)) {
        expect(await pinchAt(page, browser, x, y), place).not.toContain(true);
        await page.waitForTimeout(300);
        expect(await trail(page), place).toBe(start);
      }

      // Right of the cards there is room for names, also while this card has none.
      const inside = { cards: [stage.x + 200, middle], 'beside the cards': [right + 5, middle] } as const;
      for (const [place, [x, y]] of Object.entries(inside)) {
        await page.reload();
        expect(await pinchAt(page, browser, x, y), place).not.toContain(false);
        await expect(page.locator('#trail'), place).not.toHaveText(start ?? '');
      }
    });
  }
}
