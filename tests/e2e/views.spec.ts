import { expect, test, type Page } from '@playwright/test';

const rest = (page: Page) => page.waitForTimeout(900);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const picture = (page: Page) =>
  page.$$eval('.card[data-shown="true"]', (cards) =>
    cards.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [(element as HTMLElement).dataset.id, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

for (const [from, to] of [['Galaxy', 'List'], ['List', 'Galaxy']] as const) {
  test(`one movement: ${from} glides to ${to}, and can turn back midway`, async ({ page }) => {
    await page.goto(`/?topic=one-second&view=${from.toLowerCase()}`);
    await rest(page);
    const start = await picture(page);
    // Everything from here on happens inside the page, so that "midway" means the same on every machine.
    const { largest, midway } = await page.evaluate(
      async ([from, to]) => {
        const press = (name: string): void => document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
        const cards = [...document.querySelectorAll<HTMLElement>('.card')].slice(1);
        const centres = (): number[] => cards.flatMap((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return [x + width / 2, y + height / 2];
        });
        const first = centres();
        let last = first;
        let largest = 0;
        let midway = 0;
        press(to);
        for (let i = 0; i < 60; i++) {
          if (i === 6) press(from);
          await new Promise(requestAnimationFrame);
          const now = centres();
          largest = Math.max(largest, ...now.map((value, n) => Math.abs(value - (last[n] ?? 0))));
          if (i === 6) midway = Math.max(...now.map((value, n) => Math.abs(value - (first[n] ?? 0))));
          last = now;
        }
        return { largest, midway };
      },
      [from, to] as const,
    );
    expect(midway, 'the cards were on their way').toBeGreaterThan(20);
    expect(largest, 'no card jumps').toBeLessThan(330);
    await rest(page);
    expect(await picture(page), 'back where it began').toEqual(start);
    await button(page, to).click();
    await rest(page);
    await expect(button(page, to)).toHaveAttribute('aria-pressed', 'true');
    expect(await picture(page)).not.toEqual(start);
  });
}

test('there are two views, and an old address of the timeline opens the galaxy', async ({ page }) => {
  await page.goto('/?topic=one-second&view=timeline');
  await expect(page.locator('#view button')).toHaveCount(2);
  await expect(button(page, 'Galaxy')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#heading')).toBeVisible();
});

test('a screen reader hears which view was chosen', async ({ page }) => {
  await page.goto('/?topic=one-second');
  await rest(page);
  for (const name of ['List', 'Galaxy']) {
    await button(page, name).click();
    await expect(page.locator('#status')).toContainText(`${name} view. One second`);
  }
});

test('criterion 1 of phase 3: at least 95% of frames take 20 ms or less while the views change', async ({ page }) => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');
  await page.goto('/?topic=this-engine&view=list');
  await rest(page);
  const frames = await page.evaluate(async () => {
    const times: number[] = [];
    let last = await new Promise(requestAnimationFrame);
    for (const name of ['Galaxy', 'List', 'Galaxy', 'List', 'Galaxy', 'List']) {
      document.querySelector<HTMLElement>(`#view [aria-label="${name}"]`)?.click();
      for (let i = 0; i < 45; i++) {
        const now = await new Promise<number>(requestAnimationFrame);
        times.push(now - last);
        last = now;
      }
    }
    return times;
  });
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  console.log(`views: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, worst ${Math.max(...frames).toFixed(1)}`);
  expect(quick).toBeGreaterThanOrEqual(0.95);
});
