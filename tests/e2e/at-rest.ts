import type { Page } from '@playwright/test';

/**
 * Waits until no card has moved or changed for a few frames. The first frame after a key press only
 * sets the focus, so one still frame is not enough. Quicker than a fixed wait on a fast machine, and
 * long enough on a slow one.
 */
export const atRest = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const STILL = 4;
    const look = (): string =>
      [...document.querySelectorAll<HTMLElement>('.card')]
        .map(({ style, dataset }) => `${style.transform} ${style.height} ${dataset.focus} ${dataset.shown} ${dataset.detail} ${dataset.facts} ${dataset.chart}`)
        .join();
    let before = look();
    for (let still = 0; still < STILL; ) {
      await new Promise(requestAnimationFrame);
      const now = look();
      still = now === before ? still + 1 : 0;
      before = now;
    }
  });
