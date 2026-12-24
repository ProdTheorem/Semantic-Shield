import { expect, test, type Page, type TestInfo } from '@playwright/test';

const press = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const key of keys) await page.keyboard.press(key);
};
const down = (times: number): string[] => Array<string>(times).fill('ArrowDown');
/** Opens inner card `step` of moment `moment`, both counted from 1. */
const open = (page: Page, moment: number, step: number) => press(page, ...down(moment), 'Enter', ...down(step), 'Enter');
const picture = (page: Page, id: string) => page.locator(`[data-id="${id}"] > .picture`);

/** Everything a drawing touches that it must not: text, lines, numbers, other labels, and the edge of its card. */
const collisions = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    let seen = 0;
    for (const picture of document.querySelectorAll<HTMLElement>('.card[data-shown="true"] > .picture')) {
      // One that is still fading out counts too.
      if (picture.dataset.level === '0' && getComputedStyle(picture).opacity === '0') continue;
      seen++;
      const card = picture.parentElement as HTMLElement;
      const name = `${card.dataset.id} at ${Math.round(card.getBoundingClientRect().height)} px`;
      const drawing = picture.querySelector('svg') as SVGElement;
      const labels = [...picture.querySelectorAll<HTMLElement>('.picture-label')].filter(
        ({ dataset }) => Number(picture.dataset.level) >= Number(dataset.from),
      );
      const texts = [...card.querySelectorAll<HTMLElement>(
        ':scope > .card-head, :scope > .card-body > :is(.card-summary, .card-detail, .card-figure), :scope > .card-body > .card-facts > *',
      )];
      const edge = card.getBoundingClientRect();
      for (const part of [drawing, ...labels]) {
        const a = part.getBoundingClientRect();
        if (a.height < 1) continue;
        const what = part.textContent && part !== drawing ? part.textContent : 'the drawing';
        if (a.left < edge.left || a.right > edge.right || a.bottom > edge.bottom) found.push(`${name}: ${what} leaves the card`);
        for (const text of [...texts, ...(part === drawing ? [] : labels.filter((label) => label !== part))]) {
          const b = text.getBoundingClientRect();
          const over = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
          if (over) found.push(`${name}: ${what} lies on ${text.className} "${text.textContent}"`);
        }
      }
    }
    return { found, seen };
  });

/** The drawings in which something moves right now. Fades of the page itself do not count. */
const moving = (page: Page) =>
  page.evaluate(() => [...new Set(
    document.getAnimations()
      .filter((animation) => !(animation instanceof CSSTransition) && animation.playState === 'running')
      .map((animation) => ((animation.effect as KeyframeEffect).target?.closest('.card') as HTMLElement | null)?.dataset.id),
  )]);

for (const [width, height] of [[1280, 800], [700, 600], [1280, 1000], [900, 480]] as const) {
  test(`a drawing never touches the text over a whole zoom at ${width} x ${height}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: 0 });
    await page.goto('/');
    await page.clock.runFor(500);
    await page.clock.pauseAt(600_000);
    const problems: string[] = [];
    let seen = 0;
    const watch = async (): Promise<void> => {
      for (let frame = 0; frame < 35; frame++) {
        await page.clock.runFor(16);
        const now = await collisions(page);
        problems.push(...now.found);
        seen += now.seen;
      }
    };
    // Blood is pushed out has measured lines, a source and a drawing. Its neighbour has only a drawing.
    for (const keys of [['ArrowDown', 'Enter', ...down(2)], ['Enter'], ['Escape'], ['ArrowDown'], ['Enter'], ['Escape'], ['Escape']]) {
      await press(page, ...keys);
      await watch();
    }
    expect(seen, 'drawings really were showing').toBeGreaterThan(30);
    expect([...new Set(problems)]).toEqual([]);
  });
}

test('only the drawing in focus moves, and nothing moves out of sight', async ({ page }) => {
  await page.goto('/');
  expect(await moving(page)).toEqual([]);
  await open(page, 1, 1);
  await expect.poll(() => moving(page)).toEqual(['0.0.0']);
  await expect(picture(page, '0.0.0')).toHaveAttribute('data-level', '3');
  // Its neighbour, without going back first.
  await press(page, 'Escape', 'ArrowDown', 'Enter');
  await expect.poll(() => moving(page)).toEqual(['0.0.1']);
  await press(page, 'Escape', 'Escape');
  await expect.poll(() => moving(page)).toEqual([]);
  await expect(picture(page, '0.0.1')).toBeHidden();
  // Along a link, to a card in another part of the topic.
  await press(page, 'ArrowDown', 'ArrowDown', 'Enter', ...down(3), 'Enter');
  await expect.poll(() => moving(page)).toEqual(['0.2.2']);
  await page.getByRole('button', { name: 'Go to The valves close' }).click();
  await expect.poll(() => moving(page)).toEqual(['0.0.0']);
});

test('a slowed-down drawing holds still until the label that says so shows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 540 });
  await page.goto('/');
  await open(page, 3, 1);
  await expect(picture(page, '0.2.0')).toHaveAttribute('data-level', '2');
  await expect(picture(page, '0.2.0').getByText('100× slower')).toHaveCSS('opacity', '1');
  await expect.poll(() => moving(page)).toEqual(['0.2.0']);
  await page.setViewportSize({ width: 1280, height: 470 });
  await expect(picture(page, '0.2.0')).toHaveAttribute('data-level', '1');
  await expect.poll(() => moving(page)).toEqual([]);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const [width, height] of [[1280, 800], [700, 600]] as const) {
    test(`all fifteen show their most telling moment, standing still, at ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const problems: string[] = [];
      for (let moment = 0; moment < 5; moment++) {
        await press(page, 'ArrowDown', 'Enter');
        for (let step = 0; step < 3; step++) {
          await press(page, 'ArrowDown', 'Enter');
          const id = `0.${moment}.${step}`;
          await expect(picture(page, id)).toHaveAttribute('data-level', /[23]/);
          await expect(page.locator(`[data-id="${id}"]`)).toHaveAttribute('data-focus', 'true');
          problems.push(...(await collisions(page)).found);
          expect(await moving(page), id).toEqual([]);
          const times = await picture(page, id).evaluate((element) => [...new Set(element.getAnimations({ subtree: true }).map((a) => a.currentTime))]);
          expect(times, id).toHaveLength(1);
          await press(page, 'Escape');
        }
        await press(page, 'Escape');
      }
      expect(problems).toEqual([]);
    });
  }
});

async function expectSmooth(page: Page, info: TestInfo): Promise<void> {
  const recording = page.evaluate(
    () =>
      new Promise<{ frames: number[]; levels: string[] }>((resolve) => {
        const drawing = document.querySelector('.card[data-focus="true"] > .picture') as HTMLElement;
        const frames: number[] = [];
        const levels = new Set<string>();
        const start = performance.now();
        let last = start;
        const watch = (now: number): void => {
          frames.push(now - last);
          last = now;
          levels.add(drawing.dataset.level ?? '');
          if (now - start < 4500) requestAnimationFrame(watch);
          else resolve({ frames: frames.slice(1), levels: [...levels] });
        };
        requestAnimationFrame(watch);
      }),
  );
  for (let round = 0; round < 3; round++) {
    for (const key of ['Escape', 'Escape', 'Enter', 'Enter']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(330);
    }
  }
  const { frames, levels } = await recording;
  frames.sort((a, b) => a - b);
  const quick = frames.filter((ms) => ms <= 20).length / frames.length;
  const at = (part: number) => (frames[Math.floor(frames.length * part)] ?? 0).toFixed(1);
  const result = `${info.title}: ${(quick * 100).toFixed(1)}% of ${frames.length} frames within 20 ms, median ${at(0.5)}, p95 ${at(0.95)}, worst ${at(0.9999)}`;
  info.annotations.push({ type: 'frames', description: result });
  console.log(result);
  expect(levels.length, 'the drawing really came and went').toBeGreaterThan(2);
  expect(quick).toBeGreaterThanOrEqual(0.95);
}

test.describe('criterion 1: smooth with drawings, at least 95% of frames take 20 ms or less', () => {
  test.skip(Boolean(process.env.CI), 'The brief sets this target for a real laptop, not a CI machine');

  for (const [name, moment, step] of [['the heart', 1, 2], ['the blink trace', 2, 3], ['the hummingbird', 3, 1], ['the xenon tube', 4, 2]] as const) {
    test(name, async ({ page }, info) => {
      await page.goto('/');
      await open(page, moment, step);
      await page.waitForTimeout(1500);
      await expectSmooth(page, info);
    });
  }
});
