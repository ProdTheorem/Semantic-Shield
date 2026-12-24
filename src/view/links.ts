import type { Card } from '../content/content';
import type { Box } from '../layout/layout';

/** The space between the cards and the names, where the lines bend. */
const LANE = 56;
const MARGIN = 12;
const NAME_WIDTH = { min: 160, max: 240 };
const TITLE_LINE = 18;

interface Line {
  /** From the card to the name. */
  out: SVGPathElement;
  /**
   * On to a card, from the name or, during a journey, from the card itself. There is one for each
   * card the target sits in, and only the innermost visible one shows.
   */
  ends: { id: string; path: SVGPathElement }[];
  target: string;
  name: HTMLElement;
  /** Middle of the name, measured from the top of the list of names. */
  middle: number;
}

interface Group {
  tags: HTMLElement;
  /** A soft, wide line under all lines of the group. */
  glow: SVGPathElement;
  lines: Line[];
  height: number;
}

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};

interface Point {
  x: number;
  y: number;
}

/** Where a line meets a card: the right side, at the height of its title. */
const edge = (box: Box): Point => ({ x: box.x + box.width, y: box.y + Math.min(TITLE_LINE, box.height / 2) });

const mark = (element: HTMLElement | SVGElement, name: string, value: boolean): void => {
  if (element.dataset[name] !== String(value)) element.dataset[name] = String(value);
};
const show = (element: HTMLElement | SVGElement, shown: boolean): void => mark(element, 'shown', shown);

/** Draws the links of the card in focus: lines along the right side, and a name to follow each one. */
export class LinkLayer {
  private readonly groups = new Map<string, Group>();
  private readonly cards = new Map<string, Card>();
  /** For every card, its own id and those of the cards around it, innermost first. */
  private readonly around = new Map<string, string[]>();
  private readonly drawing = svg('svg', { 'aria-hidden': 'true' });
  /** Runs along the line of the link being travelled. */
  private readonly light = svg('path', { class: 'link-light', pathLength: '100' });
  private lane = LANE;
  private nameWidth = NAME_WIDTH.max;
  private size = { width: 0, height: 0 };
  /** What was drawn last, to draw again when the names have moved. */
  private last: Parameters<LinkLayer['draw']> | undefined;

  constructor(
    private readonly host: HTMLElement,
    private readonly stage: HTMLElement,
    root: Card,
    private readonly follow: (id: string) => void,
  ) {
    const dot = svg('marker', { id: 'link-dot', viewBox: '0 0 6 6', refX: '3', refY: '3', markerWidth: '5', markerHeight: '5' });
    dot.append(svg('circle', { class: 'link-dot', cx: '3', cy: '3', r: '3' }));
    this.drawing.append(dot);
    host.append(this.drawing);
    host.tabIndex = -1;
    host.addEventListener('keydown', (event) => {
      if (event.key.startsWith('Arrow') || event.key === 'Escape') this.release();
    });

    const collect = (card: Card, outer: string[]): void => {
      const chain = [card.id, ...outer];
      this.cards.set(card.id, card);
      this.around.set(card.id, chain);
      card.children.forEach((child) => collect(child, chain));
    };
    collect(root, []);
    for (const card of this.cards.values()) {
      if (card.links.length + card.backlinks.length > 0) this.groups.set(card.id, this.build(card));
    }
    this.drawing.append(this.light);
    this.place();
    // The stage can move without changing size, so watching the stage itself is not enough.
    window.addEventListener('resize', () => this.place());
    window.addEventListener('scroll', () => this.place(), { passive: true });
  }

  /** What a screen reader should know besides the place itself. */
  describe(id: string, returnsTo: string | undefined, tabReaches: boolean): string {
    const count = this.groups.get(id)?.lines.length ?? 0;
    const links = count === 0 ? '' : `. ${count} linked ${count === 1 ? 'card' : 'cards'}${tabReaches ? ', press Tab' : ''}`;
    const back = returnsTo === undefined ? '' : `. Escape returns to ${this.cards.get(returnsTo)?.title}`;
    return links + back;
  }

  /** Whether a point in the window is on the cards, the names, or the space between and around the names. */
  covers(x: number, y: number): boolean {
    const { left, right, top, bottom } = this.stage.getBoundingClientRect();
    return x >= left && x <= Math.max(right, left + this.nameX() + this.nameWidth) && y >= top && y <= bottom;
  }

  /** Shows the links of `focusId`, or during a journey only the link being travelled. */
  draw(
    boxes: ReadonlyMap<string, Box>,
    visible: ReadonlySet<string>,
    focusId: string,
    journey: { from: string; to: string } | undefined,
    returning: boolean,
  ): void {
    this.last = [boxes, visible, focusId, journey, returning];
    mark(this.host, 'journey', journey !== undefined);
    let travelled = '';
    const active = journey?.from ?? focusId;
    for (const [id, group] of this.groups) {
      const box = boxes.get(id);
      const shown = id === active && box !== undefined;
      show(group.tags, shown && !journey);
      if (shown) this.move(group, box);
      const drawn: string[] = [];
      for (const line of group.lines) {
        const wanted = shown && (!journey || journey.to === line.target);
        const out = wanted && !journey && visible.has(id);
        show(line.out, out);
        if (out) drawn.push(line.out.getAttribute('d') ?? '');
        const end = wanted ? line.ends.find((option) => visible.has(option.id)) : undefined;
        for (const option of line.ends) {
          show(option.path, option === end);
          const target = boxes.get(option.id);
          if (!wanted || !target) continue;
          const start = journey ? edge(box) : { x: this.nameX(), y: this.top(group, box) + line.middle };
          const to = edge(target);
          const path = this.bend(start, to);
          option.path.setAttribute('d', path);
          mark(option.path, 'up', to.y < start.y);
          if (option !== end) continue;
          drawn.push(path);
          if (journey) travelled = path;
        }
      }
      show(group.glow, drawn.length > 0);
      if (drawn.length > 0) group.glow.setAttribute('d', drawn.join(' '));
    }
    if (travelled) this.light.setAttribute('d', travelled);
    mark(this.light, 'back', returning);
    show(this.light, travelled !== '');
  }

  private move(group: Group, box: Box): void {
    const top = this.top(group, box);
    const name = this.nameX();
    group.tags.style.transform = `translate(${name}px, ${top}px)`;
    const { x, y } = edge(box);
    const half = (x + name) / 2;
    for (const { out, middle } of group.lines) {
      out.setAttribute('d', `M ${x} ${y} C ${half} ${y} ${half} ${top + middle} ${name} ${top + middle}`);
    }
  }

  /** A curve that reaches the target from the right, whichever side it starts on. */
  private bend(from: Point, to: Point): string {
    const name = this.nameX();
    const first = from.x < name ? name : to.x + 8;
    return `M ${from.x} ${from.y} C ${first} ${from.y} ${name} ${to.y} ${to.x} ${to.y}`;
  }

  private nameX(): number {
    return this.size.width + this.lane;
  }

  /** The names start level with their card, but never run off the bottom. */
  private top(group: Group, box: Box): number {
    return Math.max(0, Math.min(box.y, this.size.height - group.height));
  }

  /** Lies exactly over the stage. In a narrow window the names move left, over the edge of the cards. */
  private place(): void {
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    this.size = { width, height };
    const room = window.innerWidth - (left + width) - MARGIN;
    this.lane = Math.min(LANE, room - NAME_WIDTH.min);
    this.nameWidth = Math.min(NAME_WIDTH.max, room - this.lane);
    // Names that lie over the cards must not cover their labels, so the title rows end before them.
    if (this.groups.size > 0) this.stage.style.setProperty('--names-over', `${Math.max(0, -this.lane)}px`);
    Object.assign(this.host.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    for (const group of this.groups.values()) {
      group.tags.style.width = `${this.nameWidth}px`;
      group.height = group.tags.offsetHeight;
      for (const line of group.lines) line.middle = line.name.offsetTop + line.name.offsetHeight / 2;
    }
    // The cards may keep their size while the names move, and then nothing else would draw them.
    if (this.last) this.draw(...this.last);
  }

  /**
   * Call when the names are about to change. Focus moves to the element around them, so the next
   * Tab finds the first new name instead of carrying on after one that is gone.
   */
  private release(): void {
    this.host.focus({ preventScroll: true });
  }

  private build(card: Card): Group {
    const tags = document.createElement('div');
    tags.className = 'link-tags';
    const glow = svg('path', { class: 'link-glow' });
    this.drawing.append(glow);
    const line = (target: string, back: boolean): Line => {
      const title = this.cards.get(target)?.title ?? '';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'link';
      name.ariaLabel = back ? `Linked from ${title}` : `Go to ${title}`;
      const arrow = document.createElement('span');
      arrow.textContent = back ? '← ' : '→ ';
      name.append(arrow, title);
      name.addEventListener('click', () => {
        // Names that are fading out no longer belong to the card in focus.
        if (tags.dataset.shown !== 'true') return;
        this.release();
        this.follow(target);
      });
      tags.append(name);

      const path = (dot: boolean): SVGPathElement => {
        const element = svg('path', { class: 'link-line', ...(dot ? { 'marker-end': 'url(#link-dot)' } : {}) });
        element.dataset.back = String(back);
        this.drawing.append(element);
        return element;
      };
      // A card around both ends says nothing about where the target is.
      const shared = new Set(this.around.get(card.id));
      const outer = (this.around.get(target) ?? []).filter((id) => !shared.has(id));
      return { out: path(false), ends: outer.map((id) => ({ id, path: path(true) })), target, name, middle: 0 };
    };
    const lines = [...card.links.map((id) => line(id, false)), ...card.backlinks.map((id) => line(id, true))];
    this.host.append(tags);
    return { tags, glow, lines, height: 0 };
  }
}
