import { expect, test, type Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};

for (const width of [1280, 700]) {
  test(`the rows of a list line up in columns at ${width} px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/?topic=this-engine&view=list');
    await press(page, 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown');
    await expect(page.locator('[data-id="0.1.0"]')).toHaveAttribute('data-focus', 'true');
    // The focus is set in the first frame, but on a slow machine the list only shows some frames later.
    await expect(page.locator('[data-id="0.1.0"] .card-label')).toBeVisible();
    await expect(page.locator('[data-id="0.1.0"]')).toHaveAttribute('data-shown', 'true');
    await page.evaluate(async () => {
      for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
    });
    const columns = await page.$$eval('.card[data-shown="true"][data-id^="0.1."]', (cards) => {
      const places: Record<string, number[]> = {};
      for (const card of cards) {
        // Only this list, not what is inside its cards.
        if ((card as HTMLElement).dataset.id?.split('.').length !== 3) continue;
        for (const name of ['.card-icon', '.card-spark', '.card-links:not([data-back])', '.card-links[data-back]', '.card-label']) {
          const part = card.querySelector(name);
          if (part) (places[name] ??= []).push(Math.round(part.getBoundingClientRect().right));
        }
      }
      return places;
    });
    expect(columns['.card-label']?.length).toBeGreaterThan(3);
    for (const [name, places] of Object.entries(columns)) expect(new Set(places).size, name).toBe(1);
  });
}

test('the light runs along a line only while a link is followed, and then everything rests', async ({ page }) => {
  // The test controls the clock, so the journey is still under way when it looks.
  await page.clock.install({ time: 0 });
  await page.goto('/?topic=swedish-pancakes&view=list');
  await press(page, 'ArrowDown', 'Enter', ...Array<string>(5).fill('ArrowDown'));
  await page.clock.runFor(1500);
  await page.clock.pauseAt(600_000);
  const light = page.locator('.link-light');
  await expect(light).toHaveAttribute('data-shown', 'false');
  await page.getByRole('button', { name: 'Go to Eggs and melted butter' }).dispatchEvent('click');
  await page.clock.runFor(200);
  await expect(light).toHaveAttribute('data-shown', 'true');
  await expect(light).toHaveAttribute('data-back', 'false');
  await page.clock.runFor(2000);
  await expect(light).toHaveAttribute('data-shown', 'false');
  await press(page, 'Escape');
  await page.clock.runFor(200);
  await expect(light).toHaveAttribute('data-back', 'true');
  await page.clock.runFor(2000);
  await expect(light).toHaveAttribute('data-shown', 'false');
  // CSS runs on its own clock, so wait for it to finish. Anything that repeats would never get there.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
});
