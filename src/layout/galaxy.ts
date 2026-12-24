import { computeLayout, type Box, type LayoutInput, type Shape } from './layout';
import { openedSize, type OpenSize } from './opened';
import type { Places } from './places';

/** How much further apart the cards are when one of them fills the stage than in the overview. */
const SPREAD = 7;
/** The empty edge around the overview. */
const MARGIN = 40;
/** A topic with few cards is not spread out more than this. */
const WIDEST = 1.7;
/** The zoom at which the card in focus starts to grow into the stage. */
export const GROWS_FROM = 0.3;
/** Between a line of dots and the card that opens from it. */
const BESIDE_LINE = 2;

export interface Point {
  x: number;
  y: number;
}

/** A box in the galaxy. */
export interface GalaxyBox extends Box {
  /** 0 for a card that rests in the galaxy, 1 when it has become part of the list. */
  settled: number;
  /** 1 for a card that can be seen, 0 when another card has taken over. */
  strength: number;
  /** 0 at rest, 0.5 half open, 1 open. */
  open: number;
}

/** How far a card is opened, how large that makes it, and how far it has stepped aside for others. */
export interface Opening {
  open: number;
  size: OpenSize;
  aside: Point;
}

export interface GalaxyInput extends LayoutInput {
  places: Places;
  /** The galaxy may use more than the column the list is in. Measured from the left edge of the column. */
  field: { x: number; width: number };
  /**
   * The point of the stage, from its middle, that stays still while zooming. It alone says where you
   * are looking, so zooming out always ends in the whole galaxy, whatever happened on the way.
   */
  anchor: Point;
  /** Only for cards that are open or have moved for one that is. */
  opening?: (id: string) => Opening | undefined;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const mix = (from: number, to: number, part: number): number => from + (to - from) * part;

/** The scale of the overview, where everything fits. */
export function overviewScale({ places, field, height }: Pick<GalaxyInput, 'places' | 'field' | 'height'>): number {
  const { bounds } = places;
  const fits = Math.min((field.width - 2 * MARGIN) / bounds.width, (height - 2 * MARGIN) / bounds.height);
  return clamp(fits, 0.05, WIDEST);
}

/** The same places with enough empty room above them for a heading of this many pixels. */
export function withRoomAbove(view: Pick<GalaxyInput, 'places' | 'field' | 'height'>, heading: number): Places {
  const { spots, bounds } = view.places;
  let above = 0;
  const places = (): Places => ({ spots, bounds: { ...bounds, y: bounds.y - above, height: bounds.height + above } });
  // More room can make the picture smaller, and then the same heading needs more of it.
  for (let round = 0; round < 4; round++) {
    const scale = overviewScale({ ...view, places: places() });
    const free = (view.height - (bounds.height + above) * scale) / 2 + above * scale;
    above += Math.max(0, heading - free) * (2 / scale);
  }
  return places();
}

/** Equal steps of zoom multiply the scale equally, which is what looks like an even speed. */
export const scaleAt = (overview: number, zoom: number): number => overview * SPREAD ** clamp(zoom, 0, 1);

/** How far the view has moved from the middle of the galaxy, for each unit the anchor is from the middle. */
const reach = (overview: number, zoom: number): number => 1 / overview - 1 / scaleAt(overview, zoom);

/** Keeps the anchor on the stage, so that the view never leaves the overview. */
const onStage = (anchor: Point, width: number, height: number): Point => ({
  x: clamp(anchor.x, -width / 2, width / 2),
  y: clamp(anchor.y, -height / 2, height / 2),
});

/** Done by the time `value` reaches `until`, slowing down as it arrives. */
const early = (value: number, until: number): number => 1 - (1 - clamp(value / until, 0, 1)) ** 2;
/** Starts when `value` passes `from`. */
const late = (value: number, from: number): number => clamp((value - from) / (1 - from), 0, 1);

/** A box of the list, moved and scaled along with the card around it. */
function within(box: Box, { now, end }: { now: Box; end: Box }): Box {
  const [x, y] = [now.width / Math.max(1, end.width), now.height / Math.max(1, end.height)];
  return {
    x: now.x + (box.x - end.x) * x,
    y: now.y + (box.y - end.y) * y,
    width: box.width * x,
    height: box.height * y,
    depth: box.depth,
  };
}

type View = Pick<GalaxyInput, 'places' | 'field' | 'height' | 'anchor'>;

/** The anchor that keeps what is under the pointer in its place while zooming from one level to another. */
export function anchorForZoom(view: View, pointer: Point, from: number, to: number): Point {
  const overview = overviewScale(view);
  const before = reach(overview, from);
  const after = reach(overview, to);
  // In the overview the anchor changes nothing on screen, so it can simply move to the pointer.
  if (before <= 0) return onStage(pointer, view.field.width, view.height);
  if (after <= 0) return view.anchor;
  const shift = 1 / scaleAt(overview, from) - 1 / scaleAt(overview, to);
  const along = (anchor: number, at: number): number => (anchor * before + at * shift) / after;
  return onStage({ x: along(view.anchor.x, pointer.x), y: along(view.anchor.y, pointer.y) }, view.field.width, view.height);
}

/** The anchor after dragging the galaxy by some pixels. */
export function anchorForDrag(view: View, moved: Point, zoom: number): Point {
  const overview = overviewScale(view);
  const perPixel = scaleAt(overview, zoom) * reach(overview, zoom);
  if (perPixel <= 0) return view.anchor;
  return onStage(
    { x: view.anchor.x - moved.x / perPixel, y: view.anchor.y - moved.y / perPixel },
    view.field.width,
    view.height,
  );
}

/** Turns a place in the galaxy into one on the stage, wherever the view is now. */
export type Project = (place: Point) => Point;

export function projection(input: Pick<GalaxyInput, 'root' | 'zoom' | 'anchor' | 'attention' | keyof View>): Project {
  const { root, height, field } = input;
  const { spots, bounds } = input.places;
  const zoom = clamp(input.zoom, 0, 1);
  const overview = overviewScale(input);
  const scale = scaleAt(overview, zoom);
  const attention = input.attention(root.id);
  const middle = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const moved = reach(overview, zoom);
  const view = { x: middle.x + input.anchor.x * moved, y: middle.y + input.anchor.y * moved };
  // The view drifts to the card in focus as it grows, or the others would leave in the wrong direction.
  let drift = { x: 0, y: 0 };
  root.children.forEach((card, index) => {
    const spot = spots.get(card.id);
    const part = clamp(attention[index] ?? 0, 0, 1) * grownAt(zoom);
    if (spot) drift = { x: drift.x + (spot.x - view.x) * part, y: drift.y + (spot.y - view.y) * part };
  });
  return ({ x, y }) => ({
    x: (x - view.x - drift.x) * scale + field.x + field.width / 2,
    y: (y - view.y - drift.y) * scale + height / 2,
  });
}

/** Only from here on does the card in focus take over, so moving around in the overview stays calm. */
const grownAt = (zoom: number): number => clamp((zoom - GROWS_FROM) / (1 - GROWS_FROM), 0, 1) ** 1.5;

/**
 * The outermost level as a galaxy. Up to zoom 1 the card in focus grows until it fills the stage and
 * the dots around it glide to their rows inside it. From there on it is the same layout as the list.
 */
export function computeGalaxy(input: GalaxyInput): Map<string, GalaxyBox> {
  const { root, width, height } = input;
  const { spots } = input.places;
  const zoom = clamp(input.zoom, 0, 1);
  const overview = overviewScale(input);
  const attention = input.attention(root.id);
  const grown = grownAt(zoom);
  const project = projection(input);

  // Cards keep their size, so their titles stay readable. Only a galaxy too large for the stage shrinks them.
  const size = Math.min(1, overview);
  // What is as wide as it lasts grows with the distances, until a card starts to fill the stage.
  const long = scaleAt(overview, Math.min(zoom, GROWS_FROM));
  const boxes = new Map<string, GalaxyBox>();
  boxes.set(root.id, { x: 0, y: 0, width, height, depth: 0, settled: 1, strength: 1, open: 0 });
  const inside = computeLayout({ ...input, zoom: Math.max(1, input.zoom), attention: input.attention });

  /** `around` is the card this one sits inside: where it is now, and where it is in the list. */
  const place = (card: Shape, settled: number, strength: number, around?: { now: Box; end: Box }): void => {
    const spot = spots.get(card.id);
    const end = inside.get(card.id);
    if (!spot || !end) return;
    const opening = input.opening?.(card.id);
    const closed = { width: spot.width * (spot.long ? long : size), height: spot.height * size };
    const rest = opening ? openedSize(closed, opening.size, opening.open) : closed;
    const at = project(spot);
    // Below its line, or above it at the lower edge of the window. Close enough for the pointer to stay on it.
    const beyond = opening && spot.inLine ? (rest.height - closed.height) / 2 + (closed.height + BESIDE_LINE) * Math.min(1, opening.open * 2) : 0;
    const below = opening !== undefined && at.y + opening.size.full + 24 < height;
    const from = { x: at.x + (opening?.aside.x ?? 0), y: at.y + (opening?.aside.y ?? 0) + (below ? beyond : -beyond) };
    // An inner card heads for its row in the card as large as that is now, so it never sticks out of it.
    const to = around ? within(end, around) : end;
    // The width leads, so that text has its full lines before there is height to show them. A dot
    // first flies to its row, and only grows once it is there.
    const [there, wide, high] = around
      ? [early(settled, 0.45), late(settled, 0.3), late(settled, 0.3)]
      : [settled, 1 - (1 - settled) ** 2, settled];
    const box = { width: mix(rest.width, to.width, wide), height: mix(rest.height, to.height, high) };
    const centre = { x: mix(from.x, to.x + to.width / 2, there), y: mix(from.y, to.y + to.height / 2, there) };
    const now = { x: centre.x - box.width / 2, y: centre.y - box.height / 2, ...box, depth: spot.depth };
    // What has no row to go to fades on the way.
    const stays = end.height < 1 ? 1 - early(settled, 0.3) : 1;
    boxes.set(card.id, { ...now, settled, strength: strength * stays, open: opening?.open ?? 0 });
    for (const child of card.children) place(child, settled, strength, { now, end });
  };
  const parts = root.children.map((_, index) => grown * clamp(attention[index] ?? 0, 0, 1));
  const most = Math.max(0, ...parts);
  // The card that takes over makes the others fade, and is itself always fully there.
  root.children.forEach((card, index) => {
    const part = parts[index] ?? 0;
    place(card, part, most === 0 ? 1 : 1 - (most - part));
  });
  return boxes;
}

/** Where a main card is in the overview, from the middle of the field. */
export function overviewPoint(view: View, id: string): Point {
  const { spots, bounds } = view.places;
  const spot = spots.get(id);
  if (!spot) return view.anchor;
  const overview = overviewScale(view);
  const at = { x: spot.x - bounds.x - bounds.width / 2, y: spot.y - bounds.y - bounds.height / 2 };
  return onStage({ x: at.x * overview, y: at.y * overview }, view.field.width, view.height);
}

/** Every card on its way between the list and the galaxy. `part` is 0 in the list and 1 in the galaxy. */
export function blend(
  list: ReadonlyMap<string, Box> | undefined,
  galaxy: Map<string, GalaxyBox> | undefined,
  part: number,
): Map<string, GalaxyBox> {
  if (galaxy && !list) return galaxy;
  const boxes = new Map<string, GalaxyBox>();
  for (const [id, from] of list ?? []) {
    const to = galaxy?.get(id);
    if (to && from.height < 1) {
      // The list does not show it. It fades on the way there, or its dot would be stretched into a row.
      boxes.set(id, {
        ...to,
        x: mix(from.x + from.width / 2, to.x + to.width / 2, part) - to.width / 2,
        y: mix(from.y, to.y + to.height / 2, part) - to.height / 2,
        strength: to.strength * part,
      });
      continue;
    }
    boxes.set(
      id,
      to
        ? {
            x: mix(from.x, to.x, part),
            y: mix(from.y, to.y, part),
            width: mix(from.width, to.width, part),
            height: mix(from.height, to.height, part),
            depth: from.depth,
            settled: mix(1, to.settled, part),
            strength: mix(1, to.strength, part),
            open: to.open * part,
          }
        : { ...from, settled: 1, strength: 1, open: 0 },
    );
  }
  return boxes;
}

/** Every card on its way from one far view to another. */
export function between(one: Map<string, GalaxyBox> | undefined, other: Map<string, GalaxyBox> | undefined, part: number): Map<string, GalaxyBox> {
  if (!one || !other) return one ?? other ?? new Map();
  const boxes = new Map<string, GalaxyBox>();
  for (const [id, a] of one) {
    const b = other.get(id) ?? a;
    const at = (side: 'x' | 'y' | 'width' | 'height' | 'settled' | 'strength' | 'open'): number => mix(a[side], b[side], part);
    boxes.set(id, {
      x: at('x'), y: at('y'), width: at('width'), height: at('height'), depth: a.depth,
      settled: at('settled'), strength: at('strength'), open: at('open'),
    });
  }
  return boxes;
}
