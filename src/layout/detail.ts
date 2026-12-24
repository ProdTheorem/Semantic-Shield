import { heightForInner, heightWithRoom } from './layout';

/** How much a card shows: 0 title, 1 summary, 2 detail, 3 inner cards or the large measure. */
export type Detail = 0 | 1 | 2 | 3;

/** The smallest height at which each detail fits without being cut off. */
const NEEDED = [0, 62, 136] as const;
const FIGURE = 214;
const SLACK = 10;
/** Where the measured lines start, how high each one is, and the room the large measure needs below. */
export const FACTS = { top: 142, row: 24, below: 108 };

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

/** Whether measured lines fit between the text and the large measure, with the same slack. */
export function factsFit(height: number, rows: number, shown: boolean): boolean {
  if (rows === 0) return false;
  const needed = FACTS.top + rows * FACTS.row + FACTS.below;
  return height >= (shown ? needed : needed + SLACK);
}

/** How high the radar chart is, and what a card with inner cards makes room for. */
export const CHART = { height: 212, room: 216 };

/** The height a card needs for its chart: below the facts, or above the inner cards. */
export function chartNeeds(rows: number, innerCards: number): number {
  if (innerCards > 0) return heightWithRoom(innerCards) + CHART.room;
  return FACTS.top + rows * FACTS.row + CHART.height + FACTS.below;
}

/** Whether the chart fits, with the same slack. */
export function chartFits(height: number, needs: number, shown: boolean): boolean {
  return needs > 0 && height >= (shown ? needs : needs + SLACK);
}
