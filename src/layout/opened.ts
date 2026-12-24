import type { Box } from './layout';

/** How large a card is in the galaxy when it opens halfway (title and summary) and fully (its text). */
export interface OpenSize {
  width: number;
  half: number;
  full: number;
}

const GAP = 14;
const EDGE = 12;

const mix = (from: number, to: number, part: number): number => from + (to - from) * part;

/** The size on the way from resting, through half open, to open. Width comes first, so no line is cut. */
export function openedSize(rest: { width: number; height: number }, size: OpenSize, open: number): { width: number; height: number } {
  const width = mix(rest.width, Math.max(size.width, rest.width), Math.min(1, open * 2.5));
  const height = open < 0.5 ? mix(rest.height, size.half, open * 2) : mix(size.half, size.full, open * 2 - 1);
  return { width, height };
}

export interface Item {
  id: string;
  box: Pick<Box, 'x' | 'y' | 'width' | 'height'>;
}

interface Placed {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clear = (a: Placed, b: Placed): boolean =>
  a.x >= b.x + b.width + GAP - 0.01 ||
  b.x >= a.x + a.width + GAP - 0.01 ||
  a.y >= b.y + b.height + GAP - 0.01 ||
  b.y >= a.y + a.height + GAP - 0.01;

/**
 * How far each card has to step aside so that open cards cover neither each other nor a title.
 * The cards are placed one by one, the first in the list first, each at the free spot closest to
 * where it was. So the card someone points at goes first, and only yields to the edge of the window.
 * Worked out when something opens or moves on purpose, not in every frame.
 */
export function makeRoom(items: readonly Item[], field: { x: number; width: number; height: number }): Map<string, { x: number; y: number }> {
  const placed: Placed[] = [];
  const room = new Map<string, { x: number; y: number }>();
  for (const { id, box } of items) {
    const { width, height } = box;
    const range = {
      x: [field.x + EDGE, field.x + field.width - EDGE - width],
      y: [EDGE, field.height - EDGE - height],
    } as const;
    const inside = (value: number, [low, high]: readonly [number, number]): number => Math.max(low, Math.min(high, value));
    const home = { x: inside(box.x, range.x), y: inside(box.y, range.y) };
    // The closest free spot always touches a card or the edge, or is where the card already was.
    const xs = [home.x, ...placed.flatMap((other) => [other.x - GAP - width, other.x + other.width + GAP])];
    const ys = [home.y, ...placed.flatMap((other) => [other.y - GAP - height, other.y + other.height + GAP])];
    let best = home;
    let bestDistance = Infinity;
    for (const x of xs) {
      if (x < range.x[0] || x > Math.max(...range.x)) continue;
      for (const y of ys) {
        if (y < range.y[0] || y > Math.max(...range.y)) continue;
        const distance = Math.hypot(x - home.x, y - home.y);
        if (distance >= bestDistance || !placed.every((other) => clear({ x, y, width, height }, other))) continue;
        best = { x, y };
        bestDistance = distance;
      }
    }
    placed.push({ ...best, width, height });
    room.set(id, { x: best.x - box.x, y: best.y - box.y });
  }
  return room;
}
