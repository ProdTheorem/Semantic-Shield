import type { Box } from '../layout/layout';

const MARGIN = 8;

/** In a window too low for the stage, scrolls the page so that the card you moved to is in view. */
export function bringIntoView(stage: HTMLElement, box: Box | undefined, instant: boolean): void {
  if (!box || document.documentElement.scrollHeight <= window.innerHeight) return;
  const top = stage.getBoundingClientRect().top + box.y - MARGIN;
  const bottom = top + box.height + 2 * MARGIN;
  if (top >= 0 && bottom <= window.innerHeight) return;
  // The least that shows all of it. A card higher than the window starts at its title.
  const by = top < 0 ? top : Math.min(top, bottom - window.innerHeight);
  window.scrollBy({ top: by, behavior: instant ? 'instant' : 'smooth' });
}
