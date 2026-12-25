import type { Card } from '../content/content';
import type { GalaxyBox } from '../layout/galaxy';
import { spring, step, type Spring } from '../motion/spring';

/** Names of the inner cards show once there is this much more room between them than in the overview. */
const NAMES_FROM = 0.12;
const NAMES_FULL = 0.24;

/** How long a pulse takes from one card to the other, and how long its tail is, as a part of the way. */
const PULSE_MS = { least: 280, most: 650 };
/** A pulse to a card close by is there sooner. */
export const pulseTime = (distance: number): number => Math.min(PULSE_MS.most, Math.max(PULSE_MS.least, distance * 1.1));
const TAIL = 0.16;
const TAIL_DOTS = 10;
const LIGHT_SPEED = 14;

/** How the lines of a topic's first, second and third sort of link are drawn. The same as in the style sheet. */
const DASHES: readonly (readonly number[])[] = [[], [8, 5], [1.5, 5]];

interface Link {
  from: string;
  to: string;
  sort: number;
}

interface Point {
  x: number;
  y: number;
}

/** The lines and the names of the dots, on one canvas behind the cards of the galaxy. */
export class Sky {
  private readonly canvas = document.createElement('canvas');
  private readonly pen = this.canvas.getContext('2d');
  private readonly families: { from: string; to: string; title: string; depth: number }[] = [];
  private readonly links: Link[] = [];
  private readonly sorts: readonly string[];
  /** The lines of the open card, pointing away from it, and since when. */
  private lit: Link[] = [];
  private litAt = 0;
  private readonly light = spring(0);
  /** The lines that were lit before these. Their light goes out while the new ones light up. */
  private old: { links: Link[]; light: Spring }[] = [];
  private last = 0;
  private colours = { line: '', accent: '', dim: '' };
  private font = '';
  private field = { x: 0, width: 0, height: 0 };
  private empty = true;

  constructor(host: HTMLElement, root: Card) {
    this.sorts = root.linkSorts ?? ['linked'];
    this.canvas.className = 'sky';
    this.canvas.ariaHidden = 'true';
    host.prepend(this.canvas);
    const collect = (card: Card, depth: number): void => {
      for (const child of card.children) {
        if (depth > 0) this.families.push({ from: card.id, to: child.id, title: child.title, depth });
        collect(child, depth + 1);
      }
      for (const to of card.links) {
        // Two cards that link to each other share one line.
        if (this.links.some((link) => link.from === to && link.to === card.id)) continue;
        this.links.push({ from: card.id, to, sort: card.sorts[to] ?? 0 });
      }
    };
    collect(root, 0);
    // Reading colours from the page is slow, so it happens when the palette changes and not in a frame.
    const read = (): void => {
      const style = getComputedStyle(document.documentElement);
      const colour = (name: string): string => style.getPropertyValue(name).trim();
      this.colours = { line: colour('--line'), accent: colour('--accent'), dim: colour('--text-dim') };
      this.font = `11px ${colour('--mono')}`;
    };
    read();
    new MutationObserver(read).observe(document.documentElement, { attributeFilter: ['data-palette'] });
  }

  resize(field: { x: number; width: number }, height: number): void {
    this.field = { ...field, height };
    const ratio = window.devicePixelRatio;
    this.canvas.width = Math.round(field.width * ratio);
    this.canvas.height = Math.round(height * ratio);
    Object.assign(this.canvas.style, { left: `${field.x}px`, width: `${field.width}px`, height: `${height}px` });
    this.empty = true;
  }

  /** Lights up the lines from any of these cards to any of those, and sends a pulse along them. */
  shine(from: ReadonlySet<string>, to: ReadonlySet<string>): void {
    const lit = this.links.flatMap((link) => {
      if (from.has(link.from) && to.has(link.to)) return [link];
      return from.has(link.to) && to.has(link.from) ? [{ ...link, from: link.to, to: link.from }] : [];
    });
    this.light.target = Number(lit.length > 0);
    // The old lines stay while their light goes out.
    if (lit.length === 0) return;
    if (this.light.value > 0) this.old.push({ links: this.lit, light: { ...this.light, target: 0 } });
    this.light.value = 0;
    this.lit = lit;
    this.litAt = performance.now();
  }

  /** Moves the light on. Returns true while there is more to show. */
  advance(now: number, still: boolean): boolean {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (still) this.litAt = -Infinity;
    const changing = [this.light, ...this.old.map(({ light }) => light)].map((light) => step(light, LIGHT_SPEED, dt)).some(Boolean);
    this.old = this.old.filter(({ light }) => light.value > 0.001);
    return changing || now - this.litAt < PULSE_MS.most;
  }

  /** `strength` is 0 when the galaxy cannot be seen. Then a frame costs nothing here. */
  draw(boxes: ReadonlyMap<string, GalaxyBox>, zoom: number, strength: number, shift: number): void {
    const { pen, field, colours } = this;
    if (!pen || (strength <= 0 && this.empty)) return;
    const ratio = window.devicePixelRatio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, field.width, field.height);
    this.empty = strength <= 0;
    if (this.empty) return;
    // The style sheet has moved the canvas just as far.
    pen.translate(-field.x, -shift);
    pen.lineWidth = 1;

    pen.strokeStyle = colours.line;
    pen.globalAlpha = strength;
    pen.beginPath();
    for (const { from, to } of this.families) {
      const [a, b] = [middle(boxes, from), middle(boxes, to)];
      if (!a || !b) continue;
      pen.moveTo(a.x, a.y);
      pen.lineTo(b.x, b.y);
    }
    pen.stroke();

    pen.strokeStyle = colours.accent;
    // The others step back while some are lit.
    pen.globalAlpha = (0.45 - 0.25 * Math.min(1, Math.max(this.light.value, ...this.old.map(({ light }) => light.value)))) * strength;
    this.lines(pen, boxes, this.links);
    this.pulses(pen, boxes, strength);

    this.names(boxes, zoom, strength);
    pen.translate(0, shift);
    this.key(strength * (1 - Math.min(1, zoom / NAMES_FROM)));
  }

  /** What the lines mean. Only in the overview, where nothing else explains them. */
  private key(strength: number): void {
    const { pen, field, colours } = this;
    if (!pen || strength <= 0 || this.families.length + this.links.length === 0) return;
    pen.font = this.font;
    pen.textBaseline = 'middle';
    pen.textAlign = 'left';
    pen.lineWidth = 1;
    let x = field.x + 12;
    const y = field.height - 12;
    const parts = [
      { said: 'inside', drawn: this.families.length > 0, colour: colours.line, bend: 0, long: 22, dash: [] as readonly number[] },
      ...this.sorts.map((said, sort) => ({ said, drawn: this.links.some((link) => link.sort === sort), colour: colours.accent, dash: DASHES[sort] ?? [],
        // Dashes only show on a longer and straighter line.
        ...(this.sorts.length > 1 ? { bend: 0, long: field.width > 480 ? 34 : 20 } : { bend: 9, long: 22 }) })),
    ];
    for (const { said, drawn, colour, bend, long, dash } of parts) {
      if (!drawn) continue;
      pen.globalAlpha = strength;
      pen.strokeStyle = colour;
      pen.beginPath();
      pen.moveTo(x, y + bend / 3);
      pen.quadraticCurveTo(x + long / 2, y - bend, x + long, y + bend / 3);
      pen.setLineDash([...dash]);
      pen.stroke();
      pen.setLineDash([]);
      pen.fillStyle = colours.dim;
      pen.fillText(said, x + long + 6, y);
      x += long + 6 + pen.measureText(said).width + (field.width > 480 ? 16 : 10);
    }
  }

  private lines(pen: CanvasRenderingContext2D, boxes: ReadonlyMap<string, GalaxyBox>, links: readonly Link[]): void {
    for (const [sort] of this.sorts.entries()) {
      pen.setLineDash([...(DASHES[sort] ?? [])]);
      pen.beginPath();
      for (const link of links) {
        const curve = link.sort === sort ? this.curve(boxes, link) : undefined;
        if (!curve) continue;
        const [a, bend, b] = curve;
        pen.moveTo(a.x, a.y);
        pen.quadraticCurveTo(bend.x, bend.y, b.x, b.y);
      }
      pen.stroke();
    }
    pen.setLineDash([]);
  }

  private pulses(pen: CanvasRenderingContext2D, boxes: ReadonlyMap<string, GalaxyBox>, strength: number): void {
    pen.lineWidth = 1.5;
    for (const { links, light } of [...this.old, { links: this.lit, light: this.light }]) {
      if (light.value <= 0) continue;
      pen.globalAlpha = 0.9 * light.value * strength;
      this.lines(pen, boxes, links);
    }
    pen.lineWidth = 1;
    const since = this.last - this.litAt;
    if (this.light.value <= 0 || since >= PULSE_MS.most) return;
    pen.fillStyle = this.colours.accent;
    for (const link of this.lit) {
      const curve = this.curve(boxes, link);
      if (!curve) continue;
      const [a, bend, b] = curve;
      const part = since / pulseTime(Math.hypot(b.x - a.x, b.y - a.y));
      for (let dot = 0; dot < TAIL_DOTS; dot++) {
        // Runs the tail in at the far end too, so the light arrives instead of vanishing.
        const along = part * (1 + TAIL) - (dot / TAIL_DOTS) * TAIL;
        if (along < 0 || along > 1) continue;
        const t = along * along * (3 - 2 * along);
        const at = (from: number, over: number, to: number): number => (1 - t) ** 2 * from + 2 * t * (1 - t) * over + t * t * to;
        pen.globalAlpha = strength * (1 - dot / TAIL_DOTS);
        pen.beginPath();
        pen.arc(at(a.x, bend.x, b.x), at(a.y, bend.y, b.y), 3.5 - (dot / TAIL_DOTS) * 2.5, 0, 2 * Math.PI);
        pen.fill();
      }
    }
  }

  /** A slight bend keeps a link apart from the straight lines to the dots. It is the same both ways. */
  private curve(boxes: ReadonlyMap<string, GalaxyBox>, { from, to }: Link): [Point, Point, Point] | undefined {
    const [a, b] = [middle(boxes, from), middle(boxes, to)];
    if (!a || !b) return undefined;
    const way = from < to ? 1 : -1;
    const bend = { x: (a.x + b.x) / 2 + way * (b.y - a.y) * 0.12, y: (a.y + b.y) / 2 - way * (b.x - a.x) * 0.12 };
    return [a, bend, b];
  }

  private names(boxes: ReadonlyMap<string, GalaxyBox>, zoom: number, strength: number): void {
    const { pen, colours } = this;
    const near = (zoom - NAMES_FROM) / (NAMES_FULL - NAMES_FROM);
    if (!pen || near <= 0) return;
    pen.font = this.font;
    pen.textBaseline = 'middle';
    pen.fillStyle = colours.dim;
    const drawn: { left: number; right: number; y: number }[] = [];
    for (const { from, to, title, depth } of this.families) {
      if (depth > 1) continue;
      const [a, b, box] = [middle(boxes, from), middle(boxes, to), boxes.get(to)];
      if (!a || !b || !box) continue;
      // A dot that is becoming a row gets its title there instead.
      // One that is opening says its own name.
      const alpha = Math.min(1, near) * strength * box.strength * (1 - Math.min(1, box.settled * 8)) * (1 - Math.min(1, box.open * 4));
      if (alpha <= 0) continue;
      const left = b.x < a.x;
      const start = b.x + (left ? -1 : 1) * (box.width / 2 + 6);
      const width = pen.measureText(title).width;
      const place = { left: left ? start - width : start, right: left ? start : start + width, y: b.y };
      if (place.right < this.field.x || place.left > this.field.x + this.field.width) continue;
      // Where two would lie over each other, the first one stays readable.
      if (drawn.some((other) => Math.abs(other.y - place.y) < 14 && place.left < other.right + 6 && other.left < place.right + 6)) continue;
      drawn.push(place);
      pen.globalAlpha = alpha;
      pen.textAlign = left ? 'right' : 'left';
      pen.fillText(title, start, b.y);
    }
  }
}

function middle(boxes: ReadonlyMap<string, GalaxyBox>, id: string): Point | undefined {
  const box = boxes.get(id);
  return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
