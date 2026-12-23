import { heightForInner } from './layout';

/** How much a card shows: 0 title, 1 summary, 2 detail, 3 inner cards or the large measure. */
export type Detail = 0 | 1 | 2 | 3;

/** The smallest height at which each detail fits without being cut off. */
const NEEDED = [0, 62, 136] as const;
const FIGURE = 214;
const SLACK = 10;

/** The heights where a card gains a detail and loses it again. The slack lies in between. */
export function switchHeights(level: 1 | 2 | 3, innerCards = 0): { gains: number; loses: number } {
  const loses = level < 3 ? NEEDED[level as 1 | 2] : innerCards > 0 ? heightForInner(innerCards) : FIGURE;
  return { gains: loses + SLACK, loses };
}

/**
 * Picks the detail that fits a height. A card needs a little extra room to gain detail and keeps it
 * until it no longer fits (hysteresis), so it cannot flicker when it rests right on a threshold.
 */
export function detailFor(height: number, previous: Detail, innerCards = 0): Detail {
  for (const level of [3, 2, 1] as const) {
    const { gains, loses } = switchHeights(level, innerCards);
    if (height >= (level > previous ? gains : loses)) return level;
  }
  return 0;
}
