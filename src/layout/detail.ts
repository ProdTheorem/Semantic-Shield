/** How much a card shows: 0 title, 1 summary, 2 detail, 3 inner cards or the large measure. */
export type Detail = 0 | 1 | 2 | 3;

/** The smallest height at which each detail fits without being cut off. */
const NEEDED = [0, 62, 136, 214] as const;
const SLACK = 10;

/**
 * Picks the detail that fits a height. A card needs a little extra room to gain detail and keeps it
 * until it no longer fits (hysteresis), so it cannot flicker when it rests right on a threshold.
 */
export function detailFor(height: number, previous: Detail): Detail {
  for (const level of [3, 2, 1] as const) {
    const needed = NEEDED[level] + (level > previous ? SLACK : 0);
    if (height >= needed) return level;
  }
  return 0;
}
