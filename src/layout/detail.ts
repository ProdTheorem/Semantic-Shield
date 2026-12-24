import { heightForInner } from './layout';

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

/** How much a drawing says: 0 nothing, 1 its outline, 2 its parts, 3 its labels too. */
export type PictureLevel = 0 | 1 | 2 | 3;

/** The room a drawing keeps from the lines above it and from the bottom of the card, and the least height for each level. */
export const PICTURE = { above: 8, below: 100, levels: { 1: 96, 2: 168, 3: 250 } };

/** Where the drawing starts, below every line of facts, so it can never lie on them. */
export const pictureTop = (rows: number): number => FACTS.top + rows * FACTS.row + PICTURE.above;

/** What a drawing shows in the room that is left. The text and the measures always go first. */
export function pictureFor(height: number, rows: number, previous: PictureLevel): PictureLevel {
  const room = height - pictureTop(rows) - PICTURE.below;
  for (const level of [3, 2, 1] as const) {
    if (room >= PICTURE.levels[level] + (level > previous ? SLACK : 0)) return level;
  }
  return 0;
}
