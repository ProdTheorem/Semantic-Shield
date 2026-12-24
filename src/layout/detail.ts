import { heightForInner, heightWithRoom, NO_EXTRA, type Extra } from './layout';

/** How much a card shows: 0 title, 1 summary, 2 detail, 3 inner cards or the large measure. */
export type Detail = 0 | 1 | 2 | 3;

/** The smallest height at which each detail fits without being cut off. */
const NEEDED = [0, 62, 136] as const;
const FIGURE = 214;
const SLACK = 10;
/** Where the measured lines start, how high each one is, and the room the large measure needs below. */
export const FACTS = { top: 142, row: 24, below: 108 };

/** The heights where a card gains a detail and loses it again. The slack lies in between. */
export function switchHeights(level: 1 | 2 | 3, innerCards = 0, extra = NO_EXTRA): { gains: number; loses: number } {
  let loses = innerCards > 0 ? heightForInner(innerCards, extra) : FIGURE + extra.text;
  if (level === 1) loses = NEEDED[1] + extra.summary;
  if (level === 2) loses = NEEDED[2] + extra.text;
  return { gains: loses + SLACK, loses };
}

/**
 * Picks the detail that fits a height. A card needs a little extra room to gain detail and keeps it
 * until it no longer fits (hysteresis), so it cannot flicker when it rests right on a threshold.
 */
export function detailFor(height: number, previous: Detail, innerCards = 0, extra = NO_EXTRA): Detail {
  for (const level of [3, 2, 1] as const) {
    const { gains, loses } = switchHeights(level, innerCards, extra);
    if (height >= (level > previous ? gains : loses)) return level;
  }
  return 0;
}

const factsNeed = (rows: number, extra: Extra): number =>
  FACTS.top + extra.text + rows * FACTS.row + extra.facts + FACTS.below;

/** The height at which a card has shown everything it has, whichever way it got there. */
export function heightForAll(innerCards: number, rows: number, extra = NO_EXTRA): number {
  if (innerCards > 0) return switchHeights(3, innerCards, extra).gains;
  return rows > 0 ? factsNeed(rows, extra) + SLACK : switchHeights(3, 0, extra).gains;
}

/** Whether measured lines fit between the text and the large measure, with the same slack. */
export function factsFit(height: number, rows: number, shown: boolean, extra = NO_EXTRA): boolean {
  if (rows === 0) return false;
  const needed = factsNeed(rows, extra);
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
