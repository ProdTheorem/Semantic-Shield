import type { Card } from '../content/content';
import { mostSimilar } from '../content/scores';
import { CHART, chartFits, chartNeeds, detailFor, factsFit, type Detail } from '../layout/detail';
import type { GalaxyBox } from '../layout/galaxy';
import { NO_EXTRA, type Box, type Extra } from '../layout/layout';
import type { OpenSize } from '../layout/opened';
import { factRows, facts, figure, headColumns, icon, linkCounts, spark } from './extras';
import { make } from './make';
import { radar } from './radar';

export interface CardView {
  card: Card;
  parent: CardView | undefined;
  element: HTMLElement;
  detail: Detail;
  /** Lines of facts, 0 when it has none, and whether they show. */
  rows: number;
  factsShown: boolean;
  /** Height it takes to show its radar chart, 0 when it has none, and whether it shows. */
  chartNeeds: number;
  chartShown: boolean;
  /** Room its text needs beyond the usual, in a narrow window. */
  extra: Extra;
  shown: boolean;
  /** How it looks while it rests in the galaxy: a card, a dot, or neither. */
  sky: '' | 'card' | 'dot';
  /** The width its title and label need. */
  titleWidth: number;
  /** Its size when it opens in the galaxy, and whether its text is wrapped for that. */
  openSize: OpenSize;
  narrow: boolean;
  tight: boolean;
  /** Below 1 its title is drawn smaller, because the galaxy only fits the window with smaller cards. */
  headScale: number;
  /** The place for why it is linked to the card that is open, if it has any reasons. */
  why: HTMLElement | undefined;
}

/** In a narrower window the text wraps into the place of the chart, so there is no room for it. */
const wide = matchMedia('(min-width: 760px)');
/** Up to this width a card inside another is a round dot. */
const DOT = 26;
/** How wide a card is when it opens in the galaxy. The style sheet wraps its text for this width. */
const OPEN_WIDTH = 330;
/** Room under the text of an open card. */
const BELOW = 12;
/** From here on a card inside another shows when the card around it has room for it, as in the list. */
const IN_LIST = 0.85;
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
/** What a card in the galaxy needs beside its title and label: its edges, icon and gaps. */
const AROUND_TITLE = 74;

/** The card for which its reason is the longest. */
const longestReason = ({ reasons }: Card): string =>
  Object.keys(reasons).reduce((longest, id) => ((reasons[id]?.length ?? 0) > (reasons[longest]?.length ?? 0) ? id : longest), '');

/** Draws the cards. All cards sit side by side in the page and are only moved and resized. */
export class Stage {
  private readonly views: CardView[] = [];
  private readonly byId = new Map<string, CardView>();
  /** How wide a card must be to show a whole line of text. */
  private lineWidth = 0;

  /** Cards with a chart above their inner cards. */
  private readonly roomy = new Set<string>();
  /** Every card with scores, in the order of the file. */
  private readonly scored: Card[] = [];

  constructor(
    private readonly host: HTMLElement,
    private readonly root: Card,
  ) {
    const collect = (card: Card): void => {
      if (card.scores) this.scored.push(card);
      card.children.forEach(collect);
    };
    collect(root);
    this.add(root, undefined, 0);
    this.measure();
  }

  /** Call when the text wraps differently, before the next `draw`. */
  reserve(extras: ReadonlyMap<string, Extra>): void {
    for (const view of this.views) {
      view.extra = extras.get(view.card.id) ?? NO_EXTRA;
      if (view.chartNeeds > 0) view.chartNeeds = chartNeeds(view.rows, view.card.children.length) + view.extra.text + view.extra.facts;
    }
  }

  /** Call when the window has changed. */
  measure(): void {
    const body = this.host.querySelector<HTMLElement>('.card-body');
    // The galaxy hides texts, and what is hidden has no size.
    this.host.classList.add('measuring');
    this.lineWidth = body ? body.offsetWidth + 2 * body.offsetLeft : 0;
    // All at once: one change of style, then only reading, so the page is laid out a single time.
    this.host.classList.add('narrow');
    // Room for the longest of its reasons, so that its size stays the same whichever card asks.
    const said = this.views.map(({ why }) => why?.cloneNode(true));
    for (const { card, why } of this.views) if (why) this.say(why, card, longestReason(card));
    // At 400% browser zoom the window is narrower than an open card would be.
    const widest = document.documentElement.clientWidth - 24;
    this.host.style.setProperty('--open-width', `${Math.min(OPEN_WIDTH, widest)}px`);
    for (const view of this.views) {
      /** How far down a part ends. */
      const end = (part: string): number => {
        const [element, around] = [view.element.querySelector<HTMLElement>(part), view.element.querySelector<HTMLElement>('.card-body')];
        return element && around ? around.offsetTop + element.offsetTop + element.offsetHeight : 0;
      };
      view.openSize = { width: Math.min(widest, Math.max(OPEN_WIDTH, view.titleWidth)), half: Math.max(end('.card-summary'), end('.card-why')) + BELOW, full: end('.card-detail') + BELOW };
    }
    this.views.forEach(({ why }, index) => why?.replaceChildren(...(said[index]?.childNodes ?? [])));
    this.host.classList.remove('measuring', 'narrow');
  }

  /**
   * Has the cards linked to `from` say why they are, instead of what they are about. A card that is closing
   * keeps its words until another one opens, so that nobody sees them change.
   */
  explain(from: Card): void {
    for (const { card, element, why } of this.views) {
      const reasoned = why !== undefined && card.reasons[from.id] !== undefined;
      if (reasoned) this.say(why, card, from.id);
      const value = String(reasoned);
      if (why && element.dataset.why !== value) element.dataset.why = value;
    }
  }

  private say(why: HTMLElement, card: Card, other: string): void {
    const sort = this.root.linkSorts?.[card.sorts[other] ?? -1];
    why.replaceChildren(...(sort === undefined ? [] : [make('card-why-sort', sort)]), card.reasons[other] ?? '');
  }

  openSize(id: string): OpenSize | undefined {
    return this.byId.get(id)?.openSize;
  }

  /** How wide a card must be in the galaxy to show its whole title and label. */
  titleWidths(): Map<string, number> {
    this.host.classList.add('titles');
    for (const view of this.views) {
      const width = (part: string): number => view.element.querySelector<HTMLElement>(part)?.scrollWidth ?? 0;
      view.titleWidth = Math.ceil(width('.card-title') + width('.card-label') + AROUND_TITLE);
    }
    this.host.classList.remove('titles');
    return new Map(this.views.map(({ card, titleWidth }) => [card.id, titleWidth]));
  }

  draw(boxes: ReadonlyMap<string, Box | GalaxyBox>, focusId: string | undefined): void {
    for (const view of this.views) {
      const box = boxes.get(view.card.id);
      if (!box) continue;
      const { style, dataset } = view.element;

      const { settled, strength, open } = 'settled' in box ? box : { settled: 1, strength: 1, open: 0 };
      // The stage is made high enough for the main cards, so only cards inside those have to wait for room.
      const fits = !view.parent?.parent || (view.parent.shown && view.parent.detail === 3);
      const shown = box.height > 1 && strength > 0.02 && (fits || settled < IN_LIST);
      if (shown !== view.shown) {
        view.shown = shown;
        dataset.shown = String(shown);
      }
      // On its way out of the galaxy a card is narrower than its lines, and would cut them off.
      const wideEnough = settled >= 1 || box.width >= this.lineWidth;
      const narrow = settled < 1 && open > 0.02 && (settled === 0 || !wideEnough);
      if (narrow !== view.narrow) {
        view.narrow = narrow;
        dataset.narrow = String(narrow);
        // Now wide enough, the card wraps its lines anew. The text comes up again, so that nobody sees it jump.
        if (!narrow && settled > 0 && !stillness.matches) {
          view.element.querySelector('.card-body')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        }
      }
      const { half, full } = view.openSize;
      const opened = !narrow || box.height < half - 4 ? 0 : box.height < full - 4 ? 1 : 2;
      const detail = wideEnough && !narrow ? detailFor(box.height, view.detail, view.card.children.length, view.extra) : opened;
      if (detail !== view.detail) {
        view.detail = detail;
        dataset.detail = String(detail);
      }
      const factsShown = factsFit(box.height, view.rows, view.factsShown, view.extra);
      if (factsShown !== view.factsShown) {
        view.factsShown = factsShown;
        dataset.facts = String(factsShown);
      }
      const chartShown = chartFits(box.height, wide.matches ? view.chartNeeds : 0, view.chartShown);
      if (chartShown !== view.chartShown) {
        view.chartShown = chartShown;
        dataset.chart = String(chartShown);
      }
      const dot = box.depth > 1 && box.width < DOT;
      // A title shows once there is room for all of it.
      const tight = settled < 1 && box.width < view.titleWidth - 1 && box.depth > 1;
      if (tight !== view.tight) {
        view.tight = tight;
        dataset.tight = String(tight);
      }
      const headScale = settled < IN_LIST && box.depth === 1 ? Math.min(1, box.width / Math.max(1, view.titleWidth)) : 1;
      if (headScale !== view.headScale) {
        view.headScale = headScale;
        style.setProperty('--head-scale', String(headScale));
      }
      const sky = settled >= IN_LIST ? '' : dot ? 'dot' : 'card';
      if (sky !== view.sky) {
        view.sky = sky;
        dataset.sky = sky;
      }
      style.opacity = strength < 1 ? String(strength) : '';
      // The card that grows lies over the ones it leaves behind.
      style.zIndex = String(box.depth + (settled > 0 && settled < 1 ? 60 : Math.round(open * 40)));
      dataset.focus = String(view.card.id === focusId);
      dataset.inner = String(view.parent?.card.id === focusId);
      dataset.outer = String(view.card.children.some((child) => child.id === focusId));
      style.transform = `translate(${box.x}px, ${box.y}px)`;
      style.width = `${box.width}px`;
      style.height = `${box.height}px`;
    }
  }

  /** The extra height a card wants above its inner cards. */
  headroom(id: string): number {
    return wide.matches && this.roomy.has(id) ? CHART.room : 0;
  }

  /** The cards on screen, as of the last `draw`, for the debug overlay to read. */
  onScreen(): readonly Readonly<CardView>[] {
    return this.views.filter((view) => view.shown);
  }

  /** The cards that can be seen, as of the last `draw`. */
  visible(): Set<string> {
    return new Set(this.onScreen().map((view) => view.card.id));
  }

  private add(card: Card, parent: CardView | undefined, depth: number): void {
    const element = make('card');
    element.style.zIndex = String(depth);
    element.dataset.id = card.id;
    element.dataset.detail = '0';
    element.dataset.shown = 'false';

    const head = make('card-head');
    head.style.gridTemplateColumns = headColumns(parent?.card.children ?? [card]);
    if (card.kind) {
      element.dataset.kind = card.kind;
      head.append(icon(card.kind));
    }
    const title = make('card-title', card.title);
    // For voice control and screen readers. The arrow keys lead to every card, so Tab does not stop at each.
    title.role = 'button';
    head.append(title);
    const chart = spark(card);
    if (chart) head.append(chart);
    head.append(...linkCounts(card));
    head.append(make('card-label', card.label));
    const body = make('card-body');
    body.append(make('card-summary', card.summary), make('card-detail', card.detail));
    const why = Object.keys(card.reasons).length > 0 ? make('card-why') : undefined;
    if (why) body.append(why);
    const rows = factRows(card);
    if (rows > 0) body.append(facts(card));
    if (card.children.length === 0) {
      const large = figure(card.label);
      // The same label is read beside the title.
      large.ariaHidden = 'true';
      body.append(large);
    }
    let needs = 0;
    const { dimensions, dimensionsSource } = this.root;
    if (card.scores && dimensions) {
      needs = chartNeeds(rows, card.children.length);
      if (card.children.length > 0) this.roomy.add(card.id);
      body.append(radar(card, dimensions, mostSimilar(card, this.scored), dimensionsSource));
    }
    element.append(head, body);
    // The topic itself is always the whole, so its bar would say nothing.
    if (parent && card.share !== undefined) {
      const bar = make('card-bar');
      bar.style.setProperty('--share', String(card.share));
      element.append(bar);
    }

    const view: CardView = { card, parent, element, detail: 0, rows, factsShown: false, chartNeeds: needs, chartShown: false, extra: NO_EXTRA, shown: false, sky: '', titleWidth: 0, headScale: 1, openSize: { width: 0, half: 0, full: 0 }, narrow: false, tight: false, why };
    this.views.push(view);
    this.byId.set(card.id, view);
    this.host.append(element);
    for (const child of card.children) this.add(child, view, depth + 1);
  }
}
