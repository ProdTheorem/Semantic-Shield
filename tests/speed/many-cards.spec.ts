import { expect, test, type Page } from '@playwright/test';
import { followed, manyCards, openTopic } from './many-cards';

const SIZES = [21, 76, 200, 500];
/** SPEED_SLOW=1 runs every size a second time with the processor 4 times slower. */
const SLOWDOWNS = process.env.SPEED_SLOW ? [1, 4] : [1];
/** Criterion 1 in BRIEF.md: a frame may take this long. */
const LIMIT_MS = 20;

declare global {
  interface Window {
    speed: {
      /** Times between two frames in which something on the stage moved. */
      frames: number[];
      /** Time spent in the app's frame and event callbacks. */
      spent: number;
      raf: typeof requestAnimationFrame;
    };
  }
}

/** Runs in the page before the app: puts a stopwatch around everything the app is called for. */
function stopwatches(): void {
  const raf = window.requestAnimationFrame.bind(window);
  window.speed = { frames: [], spent: 0, raf };
  let running = false;
  const timed = <T>(run: () => T): T => {
    if (running) return run();
    running = true;
    const start = performance.now();
    try {
      return run();
    } finally {
      window.speed.spent += performance.now() - start;
      running = false;
    }
  };
  window.requestAnimationFrame = (callback) => raf((now) => timed(() => callback(now)));
  const listen = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    // The app never removes a listener, so the wrapper does not have to be found again.
    const wrapped = typeof listener === 'function'
      ? function (this: EventTarget, event: Event) { timed(() => listener.call(this, event)); }
      : listener;
    listen.call(this, type, wrapped, options);
  };
}

/** How many frames a second the browser draws when there is nothing to do. */
const frameRate = (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const times: number[] = [];
    for (let i = 0; i < 61; i++) times.push(await new Promise<number>(window.speed.raf));
    const gaps = times.slice(1).map((time, i) => time - (times[i] ?? time)).sort((a, b) => a - b);
    return Math.round(1000 / (gaps[30] ?? Infinity));
  });

/**
 * What is measured. A new view gets its own function like this one, and `measure` stays as it is.
 * Here: three times along a link and back, then three times in and out with a pinch.
 */
async function zoomAndFollow(page: Page, cards: number): Promise<void> {
  const rest = (): Promise<void> => page.waitForTimeout(900);
  const { from, to } = followed(cards);
  const title = page.locator('.card[data-focus="true"] .card-title');
  for (const key of ['ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
  await rest();
  for (let round = 0; round < 3; round++) {
    await page.locator(`.link-tags[data-shown="true"] [aria-label="Go to Card number ${to}"]`).click();
    await rest();
    await expect(title).toHaveText(`Card number ${to}`);
    await page.keyboard.press('Escape');
    await rest();
    await expect(title).toHaveText(`Card number ${from}`);
  }
  await page.keyboard.press('Escape');
  await page.mouse.move(640, 400);
  await rest();
  // Sent as Chrome reports a pinch, one a frame: wheel events with Ctrl held. Each arrives after the
  // last frame was drawn, as real input does. Sent earlier, reading a position would make the browser
  // work out the page there and then, and that would be counted as our code.
  await page.evaluate(async () => {
    const stage = document.getElementById('stage') as HTMLElement;
    const { left, top, width, height } = stage.getBoundingClientRect();
    const at = { clientX: left + width / 2, clientY: top + height / 2 };
    for (let i = 0; i < 270; i++) {
      const deltaY = i % 90 < 45 ? -5 : 5;
      stage.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY, ctrlKey: true, bubbles: true, cancelable: true }));
      await new Promise((done) => window.speed.raf(() => setTimeout(done)));
    }
  });
  await rest();
}

/** In the galaxy: opens six cards by pointing at them, then goes in and out three times with a pinch. */
async function pointAndZoom(page: Page): Promise<void> {
  const places = await page.$$eval('.card[data-sky="card"]', (cards) =>
    cards.map((card) => card.getBoundingClientRect()).map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 })),
  );
  const [first] = places;
  if (!first) throw new Error('No cards in the galaxy');
  for (let i = 0; i < 6; i++) {
    const { x, y } = places[i % places.length] ?? first;
    await page.mouse.move(x, y);
    await page.waitForTimeout(500);
  }
  await page.mouse.move(first.x, first.y);
  await page.waitForTimeout(900);
  await page.evaluate(async (at) => {
    for (let i = 0; i < 270; i++) {
      const deltaY = i % 90 < 45 ? -5 : 5;
      const target = document.elementFromPoint(at.clientX, at.clientY) ?? document.body;
      target.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY, ctrlKey: true, bubbles: true, cancelable: true }));
      await new Promise((done) => window.speed.raf(() => setTimeout(done)));
    }
  }, { clientX: first.x, clientY: first.y });
  await page.waitForTimeout(900);
}

const VIEWS = { list: zoomAndFollow, galaxy: pointAndZoom };

/** Runs a gesture and counts the frames in which it moved something. */
async function measure(page: Page, gesture: () => Promise<void>) {
  await page.evaluate(() => {
    const { speed } = window;
    speed.frames = [];
    speed.spent = 0;
    let changed = false;
    let moving = false;
    let last = 0;
    new MutationObserver(() => (changed = true)).observe(document.getElementById('stage') as HTMLElement, {
      attributeFilter: ['style'],
      subtree: true,
    });
    const watch = (now: number): void => {
      // The time since the last frame counts if the cards moved in both.
      if (moving && changed) speed.frames.push(now - last);
      moving = changed;
      changed = false;
      last = now;
      speed.raf(watch);
    };
    speed.raf(watch);
  });
  await gesture();
  const { frames, spent } = await page.evaluate(() => window.speed);
  expect(frames.length, 'NO CARD MOVED, so nothing was measured').toBeGreaterThan(50);
  frames.sort((a, b) => a - b);
  const at = (part: number): string => (frames[Math.floor((frames.length - 1) * part)] ?? 0).toFixed(1);
  return {
    'within 20 ms': `${((100 * frames.filter((ms) => ms <= LIMIT_MS).length) / frames.length).toFixed(1)}%`,
    'median ms': at(0.5),
    'p95 ms': at(0.95),
    'worst ms': at(1),
    'our code ms/frame': (spent / frames.length).toFixed(2),
    frames: frames.length,
  };
}

for (const [view, gesture] of Object.entries(VIEWS)) test(`speed with many cards: ${view}`, async ({ browser }) => {
  const rows: object[] = [];
  let rate = 0;
  for (const slowdown of SLOWDOWNS) {
    for (const cards of SIZES) {
      const page = await browser.newPage();
      await page.addInitScript(stopwatches);
      const started = Date.now();
      await openTopic(page, manyCards(cards), view as keyof typeof VIEWS);
      await expect(page.locator('.card')).toHaveCount(cards);
      const opened = Date.now() - started;
      await page.waitForTimeout(600);
      rate ||= await frameRate(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
      rows.push({ cards, CPU: `${slowdown}x`, 'opens in ms': opened, ...(await measure(page, () => gesture(page, cards))) });
      await page.close();
    }
  }
  console.log(`\nThis Chrome draws ${rate} frames a second when idle: one frame is ${(1000 / rate).toFixed(1)} ms.`);
  console.table(rows);
});
