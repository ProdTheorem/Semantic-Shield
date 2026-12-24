import type { Spot } from './places';

export type Direction = 'up' | 'down' | 'left' | 'right';

const WAY = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
/**
 * The card an arrow key leads to: the closest one in that quarter of the plane. Every direction
 * belongs to one arrow, so what lies above is never reached with the arrow to the right.
 */
export function nearby(spots: ReadonlyMap<string, Spot>, from: string, direction: Direction): string | undefined {
  const start = spots.get(from);
  if (!start) return undefined;
  const [right, down] = WAY[direction];
  let best: string | undefined;
  let least = Infinity;
  for (const [id, spot] of spots) {
    const [x, y] = [spot.x - start.x, spot.y - start.y];
    const ahead = x * right + y * down;
    if (ahead <= 0 || Math.abs(x * down + y * right) > ahead) continue;
    const distance = Math.hypot(x, y);
    if (distance < least) [best, least] = [id, distance];
  }
  return best;
}
