import type { Card } from '../content/content';
import type { Box } from '../layout/layout';
import { icon } from './extras';

/** The space between the cards and the names, where the lines bend. */
const LANE = 56;
const MARGIN = 12;
const NAME_WIDTH = { min: 160, max: 240 };
const TITLE_LINE = 18;
/**
 * What gives way when the names of a card do not fit beside it, in this order: the reasons, then room
 * around the names and second lines of titles, and last the whole list scrolls. The reasons also give
 * way in a window so narrow that the names lie mostly over the cards, whose own text comes first.
 */
const FITS = ['full', 'brief', 'tight'] as const;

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
  /** The other card's title, and why the two are related, if anyone said so. */
  title: string;
  why: string | undefined;
  /** Middle of the name, measured from the top of the list of names. */
  middle: number;
  /** Inside a card: where its line starts at the middle and ends at the name, measured from the corner of them all. */
  inside: { from: Point; to: Point };
}

/** The style sheet fades names and lines in 150 ms, but on a slow computer that starts some frames late. */
const FADE_MS = 500;
/** On a very slow one even that is over before the fading starts, so it also gets this many frames. */
const FADE_FRAMES = 3;
/** Below this they cannot be seen any more, and how often to look. */
const FADED = 0.05;
const LOOK_AGAIN_MS = 40;

/** Inside a card the names lie around its middle, this far from its edges. */
const INSIDE = 24;
/** The room between the names there, the best first. */
const BETWEEN = [26, 16, 7];
/** They do from here on, as a part of the height of the cards, and a little less on the way back. */
const INSIDE_FROM = { going: 0.35, leaving: 0.3 };

interface Group {
  card: Card;
  /** What the names lie around inside the card. Only for cards with nothing else inside. */
  hub: HTMLElement | undefined;
  /** Whether there is room for that, and whether they lie that way now. */
  roomy: boolean;
  around: boolean;
  tags: HTMLElement;
  /** A soft, wide line under all lines of the group. */
  glow: SVGPathElement;
  lines: Line[];
  height: number;
  /** How far the list is scrolled. Kept here, because asking the page on every frame makes it lay out again. */
  scrolled: number;
  /** When it was last the card in focus. */
  seenAt: number;
  /** Frames drawn since then. */
  since: number;
}

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};

/** Text inside a button, which may not hold a `div`. */
const part = (className: string, text: string): HTMLSpanElement => {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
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
  private readonly sorts: readonly string[];
  private readonly drawing = svg('svg', { 'aria-hidden': 'true' });
  /** Runs along the line of the link being travelled. */
  private readonly light = svg('path', { class: 'link-light', pathLength: '100' });
  private lane = LANE;
  private nameWidth = NAME_WIDTH.max;
  private width = 0;
  private height = 0;
  /** How far down the text of each card goes. */
  private textEnds: (id: string) => number = () => Infinity;
  private turning = 0;
  /** The part of the cards' height that is on screen, where names can be. A short window scrolls. */
  private seen = { from: 0, to: 0 };
  /** What was drawn last, to draw again when the names have moved. */
  private last: Parameters<LinkLayer['draw']> | undefined;
  /** The room the names were last fitted to, so that scrolling the page does not measure them again. */
  private fitted = '';
  /** The same width as in the style sheet. */
  private readonly below = matchMedia('(max-width: 720px)');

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
    this.sorts = root.linkSorts ?? [];
    for (const card of this.cards.values()) {
      if (card.links.length + card.backlinks.length > 0) this.groups.set(card.id, this.build(card));
    }
    this.drawing.append(this.light);
    this.place();
    // The stage can move without changing size, so watching the stage itself is not enough.
    window.addEventListener('resize', () => this.place());
    window.addEventListener('scroll', () => this.place(), { passive: true });
    // In a short window the cards are given their height after this has first looked.
    new ResizeObserver(() => this.place()).observe(stage);
  }

  /** What a screen reader should know besides the place itself. */
  describe(id: string, returnsTo: string | undefined, tabReaches: boolean): string {
    const count = this.groups.get(id)?.lines.length ?? 0;
    const links = count === 0 ? '' : `. ${count} linked ${count === 1 ? 'card' : 'cards'}${tabReaches ? ', press Tab' : ''}`;
    const back = returnsTo === undefined ? '' : `. Escape returns to ${this.cards.get(returnsTo)?.title}`;
    return links + back;
  }

  /** Tells how far down the text of each card goes, so that the names inside it stay clear of it. */
  keepClear(textEnds: (id: string) => number): void {
    this.textEnds = textEnds;
    this.fitted = '';
    this.place();
  }

  /** How high the names of a card are together. */
  heightOf(id: string): number {
    return this.groups.get(id)?.tags.offsetHeight ?? 0;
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
    const now = performance.now();
    for (const [id, group] of this.groups) {
      const box = boxes.get(id);
      const shown = id === active && box !== undefined && (journey !== undefined || this.settled(group, box));
      show(group.tags, shown && !journey);
      group.since++;
      if (shown && !journey) Object.assign(group, { seenAt: now, since: 0 });
      // While it fades out it stays with its card, or the lines would hang in the air.
      const fading = !(shown && !journey) && box !== undefined && (now - group.seenAt < FADE_MS || group.since <= FADE_FRAMES);
      if (shown || fading) this.move(group, box);
      const drawn: string[] = [];
      // Zooming out can close the card being left. The line then starts at the closest one around it.
      const left = journey && shown ? this.around.get(id)?.find((card) => visible.has(card)) : undefined;
      const leaving = left === undefined ? box : boxes.get(left);
      for (const line of group.lines) {
        const wanted = shown && (!journey || journey.to === line.target);
        const out = wanted && !journey && visible.has(id);
        show(line.out, out);
        if (out) drawn.push(line.out.getAttribute('d') ?? '');
        // Inside a card there is nothing around it for the lines to go on to.
        const end = wanted && (journey || !group.around) ? line.ends.find((option) => visible.has(option.id)) : undefined;
        for (const option of line.ends) {
          show(option.path, option === end);
          const target = boxes.get(option.id);
          if (!(wanted || fading) || !target) continue;
          const start = journey && wanted
            ? edge(leaving ?? box)
            : { x: this.nameX(), y: this.endOf(group, this.top(group, box), line.middle) };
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

  /**
   * Whether the names lie the way they should: around the middle inside their card, and beside it
   * otherwise. If not they fade out first, so that nobody sees them jump from one to the other.
   */
  private settled(group: Group, box: Box): boolean {
    const from = group.around ? INSIDE_FROM.leaving : INSIDE_FROM.going;
    const around = group.roomy && box.height > from * this.height;
    if (around === group.around) return true;
    // Asked and not timed, because a busy browser can start the fade late. The frame it starts in does not count.
    if (group.since > 1 && Number(getComputedStyle(group.tags).opacity) < FADED) {
      group.around = around;
      this.fit(group);
      return true;
    }
    // The cards may stand still by then, and nothing else would draw the names.
    clearTimeout(this.turning);
    this.turning = window.setTimeout(() => this.last && this.draw(...this.last), LOOK_AGAIN_MS);
    return false;
  }

  private move(group: Group, box: Box): void {
    if (group.around) {
      // They grow with the card, as if they were printed on it.
      const scale = Math.min(box.width / this.width, box.height / this.height);
      const x = box.x + (box.width - (this.width - 2 * INSIDE) * scale) / 2;
      const y = box.y + this.textEnds(group.card.id) * scale;
      group.tags.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      for (const { out, inside } of group.lines) {
        const from = { x: x + inside.from.x * scale, y: y + inside.from.y * scale };
        const to = { x: x + inside.to.x * scale, y: y + inside.to.y * scale };
        const half = (from.x + to.x) / 2;
        out.setAttribute('d', `M ${from.x} ${from.y} C ${half} ${from.y} ${half} ${to.y} ${to.x} ${to.y}`);
      }
      return;
    }
    const top = this.top(group, box);
    const name = this.nameX();
    group.tags.style.transform = `translate(${name}px, ${top}px)`;
    const { x, y } = edge(box);
    const half = (x + name) / 2;
    for (const { out, middle } of group.lines) {
      const end = this.endOf(group, top, middle);
      out.setAttribute('d', `M ${x} ${y} C ${half} ${y} ${half} ${end} ${name} ${end}`);
    }
  }

  /** Where a line leaves a name. A name scrolled out of the list keeps its line at the list's edge. */
  private endOf({ scrolled, height }: Group, top: number, middle: number): number {
    return top + Math.max(0, Math.min(height, middle - scrolled));
  }

  /** Shows as much of each name as fits in the height of the cards. */
  private fit(group: Group): void {
    const { tags } = group;
    group.roomy = this.fitInside(group);
    const card = this.stage.querySelector<HTMLElement>(`.card[data-id="${group.card.id}"]`);
    if (card && group.hub) mark(card, 'hub', group.roomy);
    if (group.roomy && group.around) return;
    group.around = false;
    this.layInside(group, false);
    // In a narrow window the names lie below the cards, where the page scrolls and nothing has to give way.
    const below = this.below.matches;
    const height = below ? Infinity : this.seen.to - this.seen.from;
    tags.style.width = `${this.nameWidth}px`;
    tags.style.maxHeight = '';
    const covering = !below && -this.lane > this.nameWidth / 2;
    let fits = false;
    for (const fit of covering ? FITS.slice(1) : FITS) {
      tags.dataset.fit = fit;
      fits = tags.offsetHeight <= height;
      if (fits) break;
    }
    if (!fits) {
      tags.dataset.fit = 'scroll';
      tags.style.maxHeight = `${height}px`;
    }
    group.height = tags.offsetHeight;
    group.scrolled = tags.scrollTop;
    for (const line of group.lines) {
      line.middle = line.name.offsetTop + line.name.offsetHeight / 2;
      // What is not on the screen can still be had by resting the pointer on the name.
      const full = tags.dataset.fit === 'full';
      const cut = tags.dataset.fit === 'brief' ? line.why : [line.title, line.why].filter(Boolean).join('. ');
      line.name.title = full ? '' : (cut ?? '');
    }
  }

  /** Lays the names around the middle, and tells whether they have room there. */
  private fitInside(group: Group): boolean {
    const { tags, hub } = group;
    const ends = this.textEnds(group.card.id);
    if (!hub || this.below.matches || !Number.isFinite(ends)) return false;
    this.layInside(group, true);
    tags.style.width = `${this.width - 2 * INSIDE}px`;
    tags.style.height = '';
    tags.style.maxHeight = '';
    tags.dataset.fit = 'full';
    // What is on the screen before the page is scrolled.
    const room = Math.min(this.height, window.innerHeight - this.stage.getBoundingClientRect().top - window.scrollY) - ends - INSIDE;
    // Spread out if they can be, and close together if they must.
    const fits = BETWEEN.some((between) => {
      tags.style.setProperty('--between', `${between}px`);
      return tags.offsetHeight <= room;
    });
    if (!fits || tags.scrollWidth > tags.clientWidth) return false;
    tags.style.height = `${room}px`;
    const y = hub.offsetTop + hub.offsetHeight / 2;
    for (const line of group.lines) {
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = line.name;
      const left = line.out.dataset.side === 'left';
      line.inside = {
        from: { x: hub.offsetLeft + (left ? 0 : hub.offsetWidth), y },
        to: { x: offsetLeft + (left ? offsetWidth : 0), y: offsetTop + offsetHeight / 2 },
      };
      line.name.title = '';
    }
    return true;
  }

  /** The first half of the names goes left of the middle and the rest right, each half centred, so Tab goes down one and then the other. */
  private layInside({ tags, hub, lines }: Group, inside: boolean): void {
    mark(tags, 'around', inside);
    if (!inside) tags.style.height = '';
    const left = Math.floor(lines.length / 2);
    const most = lines.length - left;
    if (hub) hub.style.gridArea = inside ? `1 / 2 / span ${2 * most}` : '';
    lines.forEach(({ name, out }, index) => {
      const side = index < left ? 'left' : 'right';
      if (inside) out.dataset.side = name.dataset.side = side;
      else {
        delete out.dataset.side;
        delete name.dataset.side;
      }
      // Two rows for each name, so that a shorter half can start half a name lower.
      const row = side === 'left' ? 1 + most - left + 2 * index : 1 + 2 * (index - left);
      name.style.gridArea = inside ? `${row} / ${side === 'left' ? 1 : 3} / span 2` : '';
    });
  }

  /** A curve that reaches the target from the right, whichever side it starts on. */
  private bend(from: Point, to: Point): string {
    const name = this.nameX();
    const first = from.x < name ? name : to.x + 8;
    return `M ${from.x} ${from.y} C ${first} ${from.y} ${name} ${to.y} ${to.x} ${to.y}`;
  }

  private nameX(): number {
    return this.width + this.lane;
  }

  /** The names start level with their card, but never leave the screen. */
  private top(group: Group, box: Box): number {
    return Math.max(this.seen.from, Math.min(box.y, this.seen.to - group.height));
  }

  /** Lies exactly over the stage. In a narrow window the names move left, over the edge of the cards. */
  private place(): void {
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    this.width = width;
    this.height = height;
    const from = Math.max(0, -top);
    this.seen = { from, to: Math.max(from, Math.min(height, window.innerHeight - top)) };
    const room = window.innerWidth - (left + width) - MARGIN;
    this.lane = Math.min(LANE, room - NAME_WIDTH.min);
    this.nameWidth = Math.min(NAME_WIDTH.max, room - this.lane);
    // Names that lie over the cards must not cover their labels, so the title rows end before them.
    if (this.groups.size > 0) this.stage.style.setProperty('--names-over', `${Math.max(0, -this.lane)}px`);
    Object.assign(this.host.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const space = `${this.lane} ${this.nameWidth} ${this.seen.to - this.seen.from} ${width} ${height}`;
    if (space !== this.fitted) {
      this.fitted = space;
      for (const group of this.groups.values()) this.fit(group);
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
    let hub: HTMLElement | undefined;
    if (this.sorts.length > 0 && card.children.length === 0) {
      hub = part('link-hub', card.label ?? '');
      // The card itself says the same.
      hub.ariaHidden = 'true';
      if (card.kind) {
        hub.dataset.kind = card.kind;
        hub.prepend(icon(card.kind));
      }
      tags.append(hub);
    }
    const glow = svg('path', { class: 'link-glow' });
    this.drawing.append(glow);
    const line = (target: string, back: boolean): Line => {
      const { title = '', kind } = this.cards.get(target) ?? {};
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'link';
      if (kind) name.dataset.kind = kind;
      const sort = card.sorts[target];
      const why = [sort === undefined ? undefined : this.sorts[sort], card.reasons[target]].filter(Boolean).join(': ') || undefined;
      const said = back ? `Linked from ${title}` : `Go to ${title}${sort !== undefined && kind ? `, ${kind}` : ''}`;
      // The name says what is on screen, the reason included, so it can be asked for by voice.
      name.ariaLabel = why === undefined ? said : `${said}. ${why}`;
      const heading = part('link-name', title);
      heading.prepend(part('link-arrow', back ? '← ' : '→ '));
      // Where links have sorts, what is at the other end matters as well: a movie and a book can share a title.
      if (sort !== undefined && kind) heading.append(icon(kind));
      name.append(heading);
      if (why !== undefined) name.append(part('link-why', why));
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
        if (sort !== undefined) element.dataset.sort = String(sort);
        this.drawing.append(element);
        return element;
      };
      // A card around both ends says nothing about where the target is.
      const shared = new Set(this.around.get(card.id));
      const outer = (this.around.get(target) ?? []).filter((id) => !shared.has(id));
      const ends = outer.map((id) => ({ id, path: path(true) }));
      const out = path(false);
      const point = (at: boolean) => (): void => {
        mark(out, 'lit', at);
        mark(this.host, 'pointing', at);
      };
      for (const event of ['pointerenter', 'focus']) name.addEventListener(event, point(true));
      for (const event of ['pointerleave', 'blur', 'click']) name.addEventListener(event, point(false));
      return { out, ends, target, name, title, why, middle: 0, inside: { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } } };
    };
    const lines = [...card.links.map((id) => line(id, false)), ...card.backlinks.map((id) => line(id, true))];
    this.host.append(tags);
    const group: Group = { card, hub, roomy: false, around: false, tags, glow, lines, height: 0, scrolled: 0, seenAt: -Infinity, since: Infinity };
    // Only a list that scrolls does this. Its lines have to follow their names.
    tags.addEventListener('scroll', () => {
      group.scrolled = tags.scrollTop;
      if (this.last) this.draw(...this.last);
    });
    return group;
  }
}
