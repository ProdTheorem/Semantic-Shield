/** What the drawings are made of. A drawing is only data: shapes, labels and movements. */

/** A moment in a movement: milliseconds from the start of the loop, and how a part looks then. */
export type Moment = [ms: number, look: { transform?: string; opacity?: number; easing?: string }];

export interface Move {
  /** The class of the part that moves. */
  part: string;
  moments: Moment[];
}

export interface Label {
  text: string;
  /** Position in the drawing's own units. */
  x: number;
  y: number;
  /** Which point of the text sits at that position. The middle, unless told otherwise. */
  align?: 'start' | 'end';
  /** The level it appears at: 3, unless it is needed to understand the movement. */
  from?: 2 | 3;
  lit?: boolean;
}

export interface Picture {
  shapes: string;
  labels: Label[];
  /** Length of one loop in milliseconds. Every part follows the same loop, so they never drift apart. */
  loop: number;
  /** The most telling moment of the loop, shown when nothing may move. */
  still: number;
  moves: Move[];
  /** A slowed-down movement waits for the label that says so. */
  movesFrom?: 2;
}

/** Every drawing uses the same sheet, so they line up and share one scale of line and text. */
export const SHEET = { width: 600, height: 360 };

export interface Point {
  x: number;
  y: number;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** A point on a circle. 0 degrees is to the right, 90 is down. */
export function polar(centre: Point, radius: number, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return { x: round(centre.x + radius * Math.cos(angle)), y: round(centre.y + radius * Math.sin(angle)) };
}

/** An arc around a centre, going clockwise when `to` is larger than `from`. */
export function arc(centre: Point, radius: number, from: number, to: number, start = 'M'): string {
  const a = polar(centre, radius, from);
  const b = polar(centre, radius, to);
  return `${start}${a.x} ${a.y}A${radius} ${radius} 0 ${Number(Math.abs(to - from) > 180)} ${Number(to > from)} ${b.x} ${b.y}`;
}

export const path = (className: string, d: string, more = ''): string => `<path class="${className}" d="${d}" ${more}/>`;

export const circle = (className: string, { x, y }: Point, r: number, more = ''): string =>
  `<circle class="${className}" cx="${x}" cy="${y}" r="${r}" ${more}/>`;

/** Shapes that wait until the drawing has room for them. */
export const from = (level: 2 | 3, shapes: string): string => `<g data-from="${level}">${shapes}</g>`;

/** Sets the point a part turns or grows around. */
export const around = ({ x, y }: Point): string => `style="transform-origin:${x}px ${y}px"`;

/** A small arrowhead at a place, pointing up when `turn` is 0. Its class can move it forward. */
export const chevron = (className: string, x: number, y: number, turn: number, size = 7): string =>
  `<g transform="translate(${x} ${y}) rotate(${turn})">${path(className, `M${-size} ${size * 0.7}L0 ${-size * 0.3}L${size} ${size * 0.7}`)}</g>`;

/** Moves an arrowhead forward once, fading in and out on the way. */
export const flow = (part: string, start: number, end: number, loop: number, far = 14): Move => {
  const [early, late] = [start + (end - start) * 0.25, start + (end - start) * 0.7];
  const still = (y: number, opacity: number) => ({ transform: `translateY(${y}px)`, opacity });
  const moments: Moment[] = [
    [start, still(far / 2, 0)],
    [early, still(far / 4, 1)],
    [late, still(-far / 5, 1)],
    [end, still(-far / 2, 0)],
  ];
  if (start > 0) moments.unshift([0, still(far / 2, 0)]);
  if (end < loop) moments.push([loop, still(-far / 2, 0)]);
  return { part, moments };
};

/**
 * A line of time under a drawing, divided into its phases, with a mark that runs along it at the same
 * speed as the drawing. `starts` is when it leaves; it waits at the end until the loop begins again.
 */
export function timeline(
  { x, y }: Point,
  width: number,
  phases: { ms: number; text: string; lit?: boolean }[],
  loop: number,
  starts = 0,
): { shapes: string; labels: Label[]; move: Move } {
  const total = phases.reduce((sum, { ms }) => sum + ms, 0);
  const labels: Label[] = [];
  let left = x;
  let shapes = '';
  for (const { ms, text, lit = false } of phases) {
    const right = round(left + (width * ms) / total);
    shapes += path(lit ? 'lit' : 'thin', `M${left} ${y}H${right}`) + path('thin', `M${left} ${y - 4}v8`);
    labels.push({ text, x: (left + right) / 2, y: y + 14, lit });
    left = right;
  }
  shapes += path('thin', `M${left} ${y - 4}v8`) + path('solid now', `M${x} ${y - 3}l4 -7h-8Z`);
  const end = starts + total;
  const moments: Moment[] = [[starts, { transform: 'translateX(0px)' }], [end, { transform: `translateX(${width}px)` }]];
  if (starts > 0) moments.unshift([0, { transform: 'translateX(0px)' }]);
  if (end < loop) moments.push([loop, { transform: `translateX(${width}px)` }]);
  return { shapes: from(3, shapes), labels, move: { part: 'now', moments } };
}

/** Shows a part for a single frame of a 60 Hz screen, the shortest thing it can do. */
export const oneFrame = (part: string, at: number, loop: number): Move => ({
  part,
  moments: [
    [0, { opacity: 0, easing: 'step-end' }],
    [at, { opacity: 1, easing: 'step-end' }],
    [at + 17, { opacity: 0, easing: 'step-end' }],
    [loop, { opacity: 0 }],
  ],
});
