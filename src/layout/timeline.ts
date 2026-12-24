import type { Timed, Timeline } from '../content/times';
import type { Shape } from './layout';
import type { Places, Spot } from './places';

/** A card with, perhaps, a time. */
export interface TimedShape extends Shape, Timed {
  children: TimedShape[];
}

/** What is drawn behind the cards of a timeline, in the same units as their places. */
export interface Axis {
  ticks: { x: number; label: string }[];
  /** The true length of cards too short for their title, which stands beside it, or below it in a narrow window. */
  marks: { id: string; x: number; y: number; width: number; above?: boolean }[];
  /** Said beside the axis when its steps are not even. */
  note?: string;
  /** Where the cards without a time start, if there are any. */
  untimed?: number;
}

export interface TimelinePlaces extends Places {
  axis: Axis;
}

/** The same edge as around the galaxy, so that the timeline fills the window at its own size. */
const EDGE = 80;
const CARD = 38;
const DOT = 12;
const SMALL_DOT = 8;
/** From the middle of a card to its first line of dots, and from there to the next. */
const TO_DOTS = 32;
const LINE = 15;
const DOT_STEP = 18;
const ROW_GAP = 16;
/** Rows are never further apart than this, however high the window is. */
const ROOMY = 56;
const TOP = 26;
/** Room for the words above the cards without a time. */
const HEADING = 26;
const BESIDE = 8;
const TICK_ROOM = 90;

const UNITS: [number, string][] = [[1e-9, 'ns'], [1e-6, 'µs'], [1e-3, 'ms'], [1, 's']];

/** A duration that is a power of ten, in the largest unit that keeps it 1 or more. */
function inWords(exponent: number): string {
  const seconds = 10 ** exponent;
  const [size, unit] = [...UNITS].reverse().find(([size]) => seconds >= size * 0.999) ?? [1e-9, 'ns'];
  return `${Number((seconds / size).toPrecision(3))} ${unit}`;
}

/** The smallest of 1, 2, 5, 10, 20 and so on that needs no more than `most` steps. */
function evenStep(length: number, most: number): number {
  const power = 10 ** Math.floor(Math.log10(length / most));
  return power * ([1, 2, 5, 10].find((step) => length / (step * power) <= most) ?? 10);
}

/** From a time to a place between 0 and `width`, and the ticks along it. */
function scaleOf(kind: Timeline, times: readonly (readonly [number, number])[], width: number) {
  const all = times.flat();
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const most = Math.max(1, Math.floor(width / TICK_ROOM));
  if (kind === 'durations') {
    const [from, to] = [Math.floor(Math.log10(low) + 1e-9), Math.ceil(Math.log10(high) - 1e-9)];
    const span = Math.max(1, to - from);
    const at = (time: number): number => ((Math.log10(time) - from) / span) * width;
    const every = Math.ceil(span / most);
    const ticks = Array.from({ length: Math.floor(span / every) + 1 }, (_, i) => from + i * every);
    return { at, ticks: ticks.map((exponent) => ({ x: at(10 ** exponent), label: inWords(exponent) })) };
  }
  // Minutes count from the start. Years get some air on both sides, as the first one is no beginning.
  const air = kind === 'years' ? Math.max(1, (high - low) * 0.04) : 0;
  const [from, to] = kind === 'years' ? [low - air, high + air] : [Math.min(0, low), high];
  const span = Math.max(1e-9, to - from);
  const at = (time: number): number => ((time - from) / span) * width;
  const step = kind === 'years' ? Math.max(1, evenStep(span, most)) : evenStep(span, most);
  const ticks: { x: number; label: string }[] = [];
  for (let n = Math.ceil(from / step - 1e-9); n * step <= to + 1e-9; n++) {
    const time = Number((n * step).toPrecision(12));
    ticks.push({ x: at(time), label: kind === 'years' ? String(time) : `${time} min` });
  }
  return { at, ticks };
}

const eachTime = (card: TimedShape): [number, number][] => [
  ...(card.time ? [card.time] : []),
  ...card.children.flatMap(eachTime),
];

/**
 * Every card placed by its time: one row for each main card, in the order of the topic. A card is as
 * wide as it lasts. One too short for its title gets a mark of its true length, and stands beside it.
 * Cards without a time come below the axis, since a place on it would be made up.
 */
export function placeOnTimeline(
  root: TimedShape,
  widthOf: (id: string) => number,
  field: { width: number; height: number },
): TimelinePlaces {
  const width = Math.max(120, field.width - EDGE);
  const spots = new Map<string, Spot>();
  const marks: Axis['marks'] = [];
  const kind = root.timeline ?? 'minutes';
  const { at, ticks } = scaleOf(kind, eachTime(root), width);

  /** Puts the cards inside this one below it as dots, and returns how many lines they take. */
  const dots = (card: TimedShape, left: number, y: number): number => {
    const taken: number[][] = [];
    const put = (inner: TimedShape, wanted: number, depth: number, from: number): void => {
      const x = Math.min(width - DOT / 2, Math.max(DOT / 2, wanted));
      let line = from;
      while (taken[line]?.some((other) => Math.abs(other - x) < DOT + 2)) line++;
      (taken[line] ??= []).push(x);
      const size = depth === 2 ? DOT : SMALL_DOT;
      spots.set(inner.id, { x, y: y + TO_DOTS + line * LINE, width: size, height: size, depth });
      inner.children.forEach((next, index) => put(next, next.time ? at(next.time[0]) : x + index * (DOT + 2), depth + 1, line + 1));
    };
    const step = Math.min(DOT_STEP, Math.max(DOT + 2, (width - left) / Math.max(1, card.children.length)));
    let next = left + DOT;
    for (const inner of card.children) {
      put(inner, inner.time ? at(inner.time[0]) : next, 2, 0);
      if (!inner.time) next += step;
    }
    return taken.length;
  };
  const rowHeight = (lines: number): number => CARD + (lines > 0 ? TO_DOTS - CARD / 2 + (lines - 1) * LINE + DOT / 2 : 0);

  const rows: { ids: string[]; height: number }[] = [];
  const row = (cards: readonly { card: TimedShape; left: number }[]): void => {
    const before = new Set(spots.keys());
    const lines = Math.max(...cards.map(({ card, left }) => dots(card, left, 0)));
    for (const { card, left } of cards) {
      const wide = card.time ? at(card.time[1]) - at(card.time[0]) : 0;
      const title = Math.min(width, widthOf(card.id));
      const long = wide >= title;
      const shown = long ? wide : title;
      spots.set(card.id, { x: left + shown / 2, y: 0, width: shown, height: CARD, depth: 1, ...(long ? { long } : {}) });
    }
    rows.push({ ids: [...spots.keys()].filter((id) => !before.has(id)), height: rowHeight(lines) });
  };

  for (const card of root.children) {
    if (!card.time) continue;
    const [start, end] = [at(card.time[0]), at(card.time[1])];
    const title = Math.min(width, widthOf(card.id));
    if (end - start >= title) {
      row([{ card, left: start }]);
      continue;
    }
    // After its mark, or before it where the axis ends. Without room on either side, below it.
    const [after, before] = [end + BESIDE, start - BESIDE - title];
    const above = after + title > width && before < 0;
    marks.push({ id: card.id, x: start, y: 0, width: end - start, ...(above ? { above } : {}) });
    row([{ card, left: above ? Math.min(start, width - title) : before < 0 || after + title <= width ? after : before }]);
  }
  const timed = rows.length;

  let line: { card: TimedShape; left: number }[] = [];
  let left = 0;
  for (const card of root.children) {
    if (card.time) continue;
    const title = Math.max(Math.min(width, widthOf(card.id)), DOT_STEP * card.children.length + DOT);
    if (line.length > 0 && left + title > width) {
      row(line);
      [line, left] = [[], 0];
    }
    line.push({ card, left });
    left += title + ROW_GAP;
  }
  if (line.length > 0) row(line);

  // What is left of the window is shared between the rows.
  const heading = rows.length > timed ? HEADING : 0;
  const needed = TOP + heading + rows.reduce((sum, { height }) => sum + height + ROW_GAP, 0);
  const free = Math.min(ROOMY, Math.max(0, (field.height - EDGE - needed) / Math.max(1, rows.length)));
  const height = Math.max(field.height - EDGE, needed);
  let y = TOP + free / 2 + CARD / 2;
  let untimed: number | undefined;
  rows.forEach(({ ids, height }, index) => {
    if (index === timed) {
      untimed = y - CARD / 2 + 8;
      y += heading;
    }
    for (const id of ids) {
      const spot = spots.get(id);
      if (spot) spots.set(id, { ...spot, y: spot.y + y });
      for (const mark of marks) if (mark.id === id) mark.y = mark.above ? y - CARD / 2 - 5 : y;
    }
    y += height + ROW_GAP + free;
  });
  return {
    spots,
    bounds: { x: 0, y: 0, width, height },
    axis: {
      ticks,
      marks,
      ...(kind === 'durations' ? { note: 'each step is 10 times longer' } : {}),
      ...(untimed === undefined ? {} : { untimed }),
    },
  };
}
