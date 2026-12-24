import type { Card } from '../content/content';
import type { GalaxyBox } from '../layout/galaxy';

/** Names of the inner cards show once there is this much more room between them than in the overview. */
const NAMES_FROM = 0.12;
const NAMES_FULL = 0.24;

interface Point {
  x: number;
  y: number;
}

/** The lines and the names of the dots, on one canvas behind the cards of the galaxy. */
export class Sky {
  private readonly canvas = document.createElement('canvas');
  private readonly pen = this.canvas.getContext('2d');
  private readonly families: { from: string; to: string; title: string; depth: number }[] = [];
  private readonly links: { from: string; to: string }[] = [];
  private colours = { line: '', accent: '', dim: '' };
  private font = '';
  private field = { x: 0, width: 0, height: 0 };
  private empty = true;

  constructor(host: HTMLElement, root: Card) {
    this.canvas.className = 'sky';
    this.canvas.ariaHidden = 'true';
    host.prepend(this.canvas);
    const collect = (card: Card, depth: number): void => {
      for (const child of card.children) {
        if (depth > 0) this.families.push({ from: card.id, to: child.id, title: child.title, depth });
        collect(child, depth + 1);
      }
      for (const to of card.links) this.links.push({ from: card.id, to });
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

  /** `strength` is 0 when the galaxy cannot be seen. Then a frame costs nothing here. */
  draw(boxes: ReadonlyMap<string, GalaxyBox>, zoom: number, strength: number): void {
    const { pen, field, colours } = this;
    if (!pen || (strength <= 0 && this.empty)) return;
    const ratio = window.devicePixelRatio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, field.width, field.height);
    this.empty = strength <= 0;
    if (this.empty) return;
    pen.translate(-field.x, 0);
    pen.lineWidth = 1;

    pen.strokeStyle = colours.line;
    pen.globalAlpha = 0.7 * strength;
    pen.beginPath();
    for (const { from, to } of this.families) {
      const [a, b] = [middle(boxes, from), middle(boxes, to)];
      if (!a || !b) continue;
      pen.moveTo(a.x, a.y);
      pen.lineTo(b.x, b.y);
    }
    pen.stroke();

    pen.strokeStyle = colours.accent;
    pen.globalAlpha = 0.45 * strength;
    pen.beginPath();
    for (const { from, to } of this.links) {
      const [a, b] = [middle(boxes, from), middle(boxes, to)];
      if (!a || !b) continue;
      pen.moveTo(a.x, a.y);
      // A slight bend keeps a link apart from the straight lines to the dots.
      pen.quadraticCurveTo((a.x + b.x) / 2 + (b.y - a.y) * 0.12, (a.y + b.y) / 2 - (b.x - a.x) * 0.12, b.x, b.y);
    }
    pen.stroke();

    this.names(boxes, zoom, strength);
  }

  private names(boxes: ReadonlyMap<string, GalaxyBox>, zoom: number, strength: number): void {
    const { pen, colours } = this;
    const near = (zoom - NAMES_FROM) / (NAMES_FULL - NAMES_FROM);
    if (!pen || near <= 0) return;
    pen.font = this.font;
    pen.textBaseline = 'middle';
    pen.fillStyle = colours.dim;
    for (const { from, to, title, depth } of this.families) {
      if (depth > 1) continue;
      const [a, b, box] = [middle(boxes, from), middle(boxes, to), boxes.get(to)];
      if (!a || !b || !box) continue;
      // A dot that is becoming a row gets its title there instead.
      const alpha = Math.min(1, near) * strength * box.strength * (1 - Math.min(1, box.settled * 8));
      if (alpha <= 0) continue;
      pen.globalAlpha = alpha;
      const left = b.x < a.x;
      pen.textAlign = left ? 'right' : 'left';
      pen.fillText(title, b.x + (left ? -1 : 1) * (box.width / 2 + 6), b.y);
    }
  }
}

function middle(boxes: ReadonlyMap<string, GalaxyBox>, id: string): Point | undefined {
  const box = boxes.get(id);
  return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
