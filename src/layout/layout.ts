/** The layout sees only the shape of the content, never its text. */
export interface Shape {
  id: string;
  children: Shape[];
}

/**
 * Room the text of a card needs beyond the usual sizes, in px. In a window wide enough for the lines
 * it was designed for, all are 0.
 */
export interface Extra {
  /** For the title row. The same for every card, so a list keeps equal rows. */
  title: number;
  /** For everything up to and including the summary. */
  summary: number;
  /** For everything up to and including the detail. */
  text: number;
  /** For the measured lines and the source. */
  facts: number;
}
export const NO_EXTRA: Extra = { title: 0, summary: 0, text: 0, facts: 0 };

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  /** How many cards this one sits inside. */
  depth: number;
}

export interface LayoutInput {
  root: Shape;
  width: number;
  height: number;
  /** 0 shows the whole topic, 1 shows one of its cards full size, and so on. */
  zoom: number;
  /** How much attention each child of a card gets. The numbers for one card add up to 1. */
  attention: (id: string) => readonly number[];
  /** 0 keeps resting cards equal; 1 gives all spare space to the card in focus. */
  openness: number;
  /** Room a card needs for longer text. Without it every card has the usual sizes. */
  extra?: (id: string) => Extra;
}

export const HEADER = 140;
const ROW = 38;
const GAP = 6;
const INSET = 14;
/** The lowest a card can be with its title still whole. */
const TITLE_FITS = 32;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** The height a card needs before its inner cards can show their titles. */
export function heightForInner(count: number, extra = NO_EXTRA): number {
  return HEADER + extra.text + INSET + count * (TITLE_FITS + extra.title) + (count - 1) * GAP;
}

/**
 * Shares a fixed height between cards. `takeover` runs from 0 (resting list) to 1 (the card in
 * focus has everything). The result always adds up to `total`, so space is moved, never created.
 */
export function shareHeight(
  total: number,
  attention: readonly number[],
  openness: number,
  takeover: number,
  resting = ROW,
): number[] {
  const count = attention.length;
  const positive = attention.map((value) => Math.max(0, value));
  const sum = positive.reduce((a, b) => a + b, 0) || 1;
  const row = Math.min(resting, total / count);
  const spare = total - row * count;
  return positive.map((value) => {
    const focus = value / sum;
    const share = row + spare * (openness * focus + (1 - openness) / count);
    return (1 - takeover) * share + takeover * total * focus;
  });
}

export function computeLayout(input: LayoutInput): Map<string, Box> {
  const boxes = new Map<string, Box>();

  const place = (shape: Shape, box: Box, takeover: number): void => {
    boxes.set(shape.id, box);
    const count = shape.children.length;
    if (count === 0) return;

    const rest = 1 - takeover;
    const { title, text } = input.extra?.(shape.id) ?? NO_EXTRA;
    const header = Math.min(box.height, (HEADER + text) * rest);
    const inner = Math.max(0, box.height - header - INSET * rest);
    const gap = Math.min(GAP * rest, inner / (count * 4));
    const attention = input.attention(shape.id);
    const heights = shareHeight(inner - gap * (count - 1), attention, input.openness, takeover, ROW + title);

    let y = box.y + header;
    shape.children.forEach((child, index) => {
      const height = heights[index] ?? 0;
      const depth = box.depth + 1;
      const childBox = { x: box.x + INSET * rest, y, width: box.width - 2 * INSET * rest, height, depth };
      place(child, childBox, clamp01(input.zoom - depth) * clamp01(attention[index] ?? 0));
      y += height + gap;
    });
  };

  const { root, width, height, zoom } = input;
  place(root, { x: 0, y: 0, width, height, depth: 0 }, clamp01(zoom));
  return boxes;
}
