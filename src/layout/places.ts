import type { Shape } from './layout';

/** The centre of a card in the galaxy, in the galaxy's own units, and the room it takes at rest. */
export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 1 for a main card, 2 for a card inside it, and so on. */
  depth: number;
}

export interface Places {
  /** Every card except the topic itself, by id. */
  spots: ReadonlyMap<string, Spot>;
  /** The smallest rectangle around all spots, their size included. */
  bounds: { x: number; y: number; width: number; height: number };
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * A main card with its dots. It is arranged once, around 0,0, and then only moved as a whole,
 * so nothing inside it can start to overlap later.
 */
interface Group {
  id: string;
  spots: [string, Spot][];
  /** What other groups must stay away from: each spot. Names may reach into another group's space. */
  rects: Rect[];
  /** Around all the rects. */
  box: Rect;
}

interface Point {
  x: number;
  y: number;
}

const CARD_HEIGHT = 38;
const CARD_GAP = 24;
const DOT = 12;
const SMALL_DOT = 8;
const DOT_GAP = 6;
/** Where the name beside a depth-2 dot goes: its size, and how far from the dot it starts. */
const NAME = { width: 150, height: 16, offset: 11 };
/** Up to this many dots fit on an ellipse of the usual size; more make it larger. */
const USUAL_DOTS = 9;
/** Turning each group this much further than the last never repeats, so none look stamped. */
const TURN = 2.39996;
/** The kind of picture the galaxy becomes. */
export interface Picture {
  /** How much wider than high. */
  aspect: number;
  /** Between groups. More than the card gap, so that each group reads as one thing. */
  gap: number;
  /** How far groups may sit above or below their row, so that the rows do not show. */
  scatter: number;
  rowStep: number;
}
/** For a laptop window. */
export const LANDSCAPE: Picture = { aspect: 1.6, gap: 36, scatter: 36, rowStep: 110 };
/** For a phone held upright. Close together, because every bit of space makes the titles smaller. */
export const PORTRAIT: Picture = { aspect: 0.62, gap: 14, scatter: 7, rowStep: 46 };
/** Rows of fewer groups are drawn in, which rounds the picture into a loose ring. */
const SHORT_ROW = 0.66;
/** How much larger a picture may get for the sake of shorter links. */
const SLACK = 1.25;
/** These only limit the work: trading places and finding the width both settle quickly. */
const PASSES = 3;
const SHAPES_TRADED = 3;
const FITS = 5;
/**
 * The work for one shape: tries times the square of the number of groups. Up to 28 groups get
 * every try, which is what Movies and books has. With 117 tries instead of 1134 it was a tangle.
 */
const WORK = 1_000_000;

/** `links` are pairs of card ids. `widthOf` is how wide a main card must be to show its whole title. */
export function placeCards(
  root: Shape,
  links: readonly (readonly [string, string])[],
  widthOf: (id: string) => number,
  picture = LANDSCAPE,
): Places {
  const groups = root.children.map((card, index) => arrange(card, widthOf(card.id), index));
  const at = settle(groups, weigh(root, links), picture);
  const spots = new Map<string, Spot>();
  for (const group of groups) {
    const centre = at.get(group) ?? { x: 0, y: 0 };
    for (const [id, spot] of group.spots) spots.set(id, { ...spot, x: spot.x + centre.x, y: spot.y + centre.y });
  }
  return { spots, bounds: boundsOf([...spots.values()]) };
}

function boundsOf(spots: readonly Spot[]): Places['bounds'] {
  if (spots.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const box = around(spots.map((spot) => rect(spot.x, spot.y, spot.width, spot.height)));
  return { x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top };
}

const rect = (x: number, y: number, width: number, height: number): Rect => ({
  left: x - width / 2,
  top: y - height / 2,
  right: x + width / 2,
  bottom: y + height / 2,
});

const around = (rects: readonly Rect[]): Rect => ({
  left: Math.min(...rects.map((r) => r.left)),
  top: Math.min(...rects.map((r) => r.top)),
  right: Math.max(...rects.map((r) => r.right)),
  bottom: Math.max(...rects.map((r) => r.bottom)),
});

const spotRect = (spot: Spot): Rect => rect(spot.x, spot.y, spot.width, spot.height);

/** Whether two rectangles are at least `gap` apart. */
const apart = (a: Rect, b: Rect, gap: number): boolean =>
  a.left >= b.right + gap || a.right <= b.left - gap || a.top >= b.bottom + gap || a.bottom <= b.top - gap;

/** Spreads the dots of one main card evenly on an ellipse around it. */
function arrange(card: Shape, width: number, index: number): Group {
  const main: Spot = { x: 0, y: 0, width, height: CARD_HEIGHT, depth: 1 };
  const spots: Group['spots'] = [[card.id, main]];
  const count = card.children.length;
  const usual = Math.min(count, USUAL_DOTS);
  const grow = Math.max(1, count / USUAL_DOTS);
  // Wide enough that no point of the ellipse comes too close to the card.
  const across = Math.max(150 + 6 * usual, width / 2 + 90) * grow;
  const down = (70 + 4 * usual) * grow;
  const dots = card.children.map((child, i) => {
    const angle = 0.5 + index * TURN + (i / count) * 2 * Math.PI;
    const spot = { x: Math.cos(angle) * across, y: Math.sin(angle) * down, width: DOT, height: DOT, depth: 2 };
    spots.push([child.id, spot]);
    return { child, spot };
  });

  const names = dots.map(({ spot }) => {
    const side = spot.x < 0 ? -1 : 1;
    return rect(spot.x + side * (NAME.offset + NAME.width / 2), spot.y, NAME.width, NAME.height);
  });
  const free = (spot: Spot): boolean => {
    const own = spotRect(spot);
    return (
      apart(own, spotRect(main), CARD_GAP) &&
      spots.every(([, other]) => apart(own, spotRect(other), DOT_GAP)) &&
      names.every((name) => apart(own, name, 0))
    );
  };
  for (const { child, spot } of dots) fan(child, spot, spots, free);

  const rects = spots.map(([, spot]) => spotRect(spot));
  return { id: card.id, spots, rects, box: around(rects) };
}

/**
 * Fans everything inside a dot outwards from it, away from the main card. It takes the free places
 * closest to straight out first, on arcs that grow until all have one, and keeps off the names.
 */
function fan(shape: Shape, parent: Spot, spots: Group['spots'], free: (spot: Spot) => boolean): void {
  const inner: { id: string; depth: number }[] = [];
  const collect = (from: Shape, depth: number): void => {
    for (const child of from.children) {
      inner.push({ id: child.id, depth });
      collect(child, depth + 1);
    }
  };
  collect(shape, 3);

  const outwards = Math.atan2(parent.y, parent.x);
  let next = 0;
  for (let radius = 24; next < inner.length; radius += SMALL_DOT + DOT_GAP) {
    const step = (SMALL_DOT + DOT_GAP + 1) / radius;
    for (let turn = 0; next < inner.length && turn * step <= 3.8; turn++) {
      // 0, 1, -1, 2, -2 and so on: alternately to each side of straight out.
      const angle = outwards + Math.ceil(turn / 2) * (turn % 2 === 1 ? step : -step);
      const card = inner[next];
      if (!card) break;
      const spot = {
        x: parent.x + Math.cos(angle) * radius,
        y: parent.y + Math.sin(angle) * radius,
        width: SMALL_DOT,
        height: SMALL_DOT,
        depth: card.depth,
      };
      if (!free(spot)) continue;
      spots.push([card.id, spot]);
      next++;
    }
  }
}

/** How many links join each pair of main cards. Links inside one group pull nothing. */
function weigh(root: Shape, links: readonly (readonly [string, string])[]): Map<string, Map<string, number>> {
  const mainOf = new Map<string, string>();
  const mark = (shape: Shape, main: string): void => {
    mainOf.set(shape.id, main);
    for (const child of shape.children) mark(child, main);
  };
  for (const card of root.children) mark(card, card.id);

  const weights = new Map<string, Map<string, number>>(root.children.map((card) => [card.id, new Map()]));
  for (const [from, to] of links) {
    const a = mainOf.get(from);
    const b = mainOf.get(to);
    if (a === undefined || b === undefined || a === b) continue;
    weights.get(a)?.set(b, (weights.get(a)?.get(b) ?? 0) + 1);
    weights.get(b)?.set(a, (weights.get(b)?.get(a) ?? 0) + 1);
  }
  return weights;
}

type Weights = ReturnType<typeof weigh>;

interface Arrangement {
  at: Map<Group, Point>;
  /** How large a window it needs. Lower is better. */
  price: number;
  /** How far the links have to reach, all together. */
  stretch: number;
}

/**
 * Scatters the groups in loose rows such as 2-1-2, which reads as a galaxy and not as a list. The
 * sizes alone say which shares of rows are about as compact as the best one. In each of those,
 * linked groups then trade places, and the one with the shortest links wins. Without links the
 * groups stay in reading order.
 */
function settle(groups: readonly Group[], weights: Weights, picture: Picture): Map<Group, Point> {
  const total = groups.length;
  if (total === 0) return new Map();
  // From four cards on, one row would be a line, and one card in each row would be a column.
  const [fewest, most] = total < 4 ? [1, Math.min(2, total)] : [2, Math.ceil(total / 2)];
  const shapes = Array.from({ length: most - fewest + 1 }, (_, i) => rowSizes(total, fewest + i))
    .flat()
    .map((sizes) => ({ sizes, price: setOut(groups, sizes, weights, picture).price }))
    .sort((a, b) => a.price - b.price);
  const limit = (shapes[0]?.price ?? 0) * SLACK;
  return shapes
    .filter((shape) => shape.price <= limit)
    .slice(0, SHAPES_TRADED)
    .map((shape) => trade(groups, shape.sizes, weights, picture, limit))
    .reduce((a, b) => (b.stretch < a.stretch - 1e-6 ? b : a)).at;
}

/**
 * The ways to share `total` groups over `count` rows, with the extra ones in the middle rows or the
 * outer ones. From three rows on, only shares that look the same from top and bottom are balanced.
 */
function rowSizes(total: number, count: number): number[][] {
  const middle = (count - 1) / 2;
  const rows = Array.from({ length: count }, (_, i) => i);
  const shares = [1, -1].map((sign) => {
    const first = [...rows].sort((a, b) => sign * (Math.abs(a - middle) - Math.abs(b - middle)) || a - b);
    const extra = new Set(first.slice(0, total % count));
    return rows.map((i) => Math.floor(total / count) + (extra.has(i) ? 1 : 0));
  });
  return count < 3 ? shares : shares.filter((sizes) => sizes.every((size, i) => size === sizes[count - 1 - i]));
}

/** Swaps two groups whenever that shortens the links and the picture stays nearly as compact. */
function trade(
  groups: readonly Group[],
  sizes: readonly number[],
  weights: Weights,
  picture: Picture,
  limit: number,
): Arrangement {
  const order = [...groups];
  const linked = (i: number): boolean => (weights.get(order[i]?.id ?? '')?.size ?? 0) > 0;
  let best = setOut(order, sizes, weights, picture);
  // Counted and not timed, so that a topic looks the same on every computer.
  let tries = WORK / order.length ** 2;
  for (let pass = 0, better = true; better && pass < PASSES; pass++) {
    better = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        if (!linked(i) && !linked(j)) continue;
        if (tries-- <= 0) return best;
        swap(order, i, j);
        const tried = setOut(order, sizes, weights, picture);
        if (tried.price <= limit && tried.stretch < best.stretch - 1e-6) [best, better] = [tried, true];
        else swap(order, i, j);
      }
    }
  }
  return best;
}

function swap<T>(list: T[], i: number, j: number): void {
  const a = list[i] as T;
  list[i] = list[j] as T;
  list[j] = a;
}

interface Row {
  places: { group: Group; x: number; y: number }[];
  /** Its width with the groups as close together as they go. */
  width: number;
}

/** Gives every group a slot, then spreads the rows until the picture is as wide as a window. */
function setOut(order: readonly Group[], sizes: readonly number[], weights: Weights, picture: Picture): Arrangement {
  let next = 0;
  const rows = sizes.map((size) => packRow(order.slice(next, next + size), (next += size) - size, picture));
  const narrowest = Math.max(...rows.map((row) => row.width));
  const longest = Math.max(...sizes);

  let width = narrowest;
  let stacked = stack(rows, width, longest, picture);
  for (let fit = 1; fit < FITS; fit++) {
    width = (width + Math.max(narrowest, picture.aspect * stacked.height)) / 2;
    stacked = stack(rows, width, longest, picture);
  }

  // Still too flat: move the rows apart, which cannot make anything overlap.
  const missing = Math.max(0, stacked.width / picture.aspect - stacked.height) / Math.max(1, rows.length - 1);
  const at = new Map<Group, Point>();
  stacked.rows.forEach((row, i) => {
    for (const { group, x, y } of row) at.set(group, { x, y: y + i * missing });
  });
  const price = Math.max(stacked.width / picture.aspect, stacked.height);
  return { at, price, stretch: stretch(at, weights) };
}

function stretch(at: ReadonlyMap<Group, Point>, weights: Weights): number {
  const places = new Map([...at].map(([group, point]) => [group.id, point]));
  let sum = 0;
  for (const [id, from] of places) {
    for (const [other, weight] of weights.get(id) ?? []) {
      const to = places.get(other);
      // Every pair is met twice, so each time counts half.
      if (to) sum += (weight / 2) * Math.hypot(from.x - to.x, from.y - to.y);
    }
  }
  return sum;
}

/** Puts groups side by side, a little up or down, as close as their dots allow. */
function packRow(row: readonly Group[], first: number, { gap, scatter }: Picture): Row {
  const places: Row['places'] = [];
  for (const [i, group] of row.entries()) {
    const y = ((((first + i) * 0.618) % 1) - 0.5) * 2 * scatter;
    const left = places[i - 1];
    const x = left ? left.x + clearance(left.group, group, y - left.y, gap) : 0;
    places.push({ group, x, y });
  }
  const { left, right } = extent(places);
  return { places, width: right - left };
}

const extent = (places: Row['places']): { left: number; right: number } => ({
  left: Math.min(...places.map((p) => p.x + p.group.box.left)),
  right: Math.max(...places.map((p) => p.x + p.group.box.right)),
});

/** How far right of `left` the centre of `right` must be, when it sits `drop` lower. */
function clearance(left: Group, right: Group, drop: number, gap: number): number {
  // Never closer than this, so that neighbours stay in order even if no dots are level.
  let needed = (left.box.right - right.box.left) / 2;
  for (const a of left.rects) {
    for (const b of right.rects) {
      const level = a.top < b.bottom + drop + gap && b.top + drop < a.bottom + gap;
      if (level) needed = Math.max(needed, a.right - b.left + gap);
    }
  }
  return needed;
}

/**
 * Spreads each row over `width` and moves it up as far as it goes. A row may nest between the
 * groups above it, so the picture has no large holes.
 */
function stack(rows: readonly Row[], width: number, longest: number, { gap, rowStep }: Picture) {
  const taken: Rect[] = [];
  let level = -rowStep;
  const placed = rows.map((row) => {
    const span = row.places.length === longest ? width : Math.max(row.width, width * SHORT_ROW);
    const extra = Math.max(0, span - row.width) / Math.max(1, row.places.length - 1);
    const spread = row.places.map((p, i) => ({ ...p, x: p.x + i * extra }));
    const { left, right } = extent(spread);
    const centred = spread.map((p) => ({ ...p, x: p.x - (left + right) / 2 }));

    let lowest = level + rowStep;
    for (const { group, x, y } of centred) {
      for (const own of group.rects) {
        for (const other of taken) {
          if (x + own.left < other.right + gap && x + own.right > other.left - gap) {
            lowest = Math.max(lowest, other.bottom + gap - own.top - y);
          }
        }
      }
    }
    level = lowest;
    return centred.map((p) => {
      const at = { group: p.group, x: p.x, y: level + p.y };
      taken.push(...p.group.rects.map((r) => shift(r, at)));
      return at;
    });
  });
  const box = around(taken);
  return { rows: placed, width: box.right - box.left, height: box.bottom - box.top };
}

const shift = (r: Rect, by: Point): Rect => ({
  left: r.left + by.x,
  top: r.top + by.y,
  right: r.right + by.x,
  bottom: r.bottom + by.y,
});
