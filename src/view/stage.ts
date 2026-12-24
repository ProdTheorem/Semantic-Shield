import type { Card } from '../content/content';
import { mostSimilar } from '../content/scores';
import { CHART, chartFits, chartNeeds, detailFor, factsFit, FACTS, type Detail } from '../layout/detail';
import type { Box } from '../layout/layout';
import { factRows, facts, icon, linkCount, spark } from './extras';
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
  shown: boolean;
}

/** In a narrower window the text wraps into the place of the chart, so there is no room for it. */
const wide = matchMedia('(min-width: 760px)');

/** Draws the cards. All cards sit side by side in the page and are only moved and resized. */
export class Stage {
  private readonly views: CardView[] = [];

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
  }

  draw(boxes: ReadonlyMap<string, Box>, focusId: string | undefined): void {
    for (const view of this.views) {
      const box = boxes.get(view.card.id);
      if (!box) continue;
      const { style, dataset } = view.element;

      const shown = box.height > 1 && (!view.parent || (view.parent.shown && view.parent.detail === 3));
      if (shown !== view.shown) {
        view.shown = shown;
        dataset.shown = String(shown);
      }
      const detail = detailFor(box.height, view.detail, view.card.children.length);
      if (detail !== view.detail) {
        view.detail = detail;
        dataset.detail = String(detail);
      }
      const factsShown = factsFit(box.height, view.rows, view.factsShown);
      if (factsShown !== view.factsShown) {
        view.factsShown = factsShown;
        dataset.facts = String(factsShown);
      }
      const chartShown = chartFits(box.height, wide.matches ? view.chartNeeds : 0, view.chartShown);
      if (chartShown !== view.chartShown) {
        view.chartShown = chartShown;
        dataset.chart = String(chartShown);
      }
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
    if (card.kind) head.append(icon(card.kind));
    head.append(make('card-title', card.title));
    for (const extra of [spark(card), linkCount(card)]) if (extra) head.append(extra);
    head.append(make('card-label', card.label));
    const body = make('card-body');
    body.append(make('card-summary', card.summary), make('card-detail', card.detail));
    const rows = factRows(card);
    if (rows > 0) body.append(facts(card));
    if (card.children.length === 0) body.append(make('card-figure', card.label));
    let needs = 0;
    const { dimensions, dimensionsSource } = this.root;
    if (card.scores && dimensions) {
      needs = chartNeeds(rows, card.children.length);
      if (card.children.length > 0) this.roomy.add(card.id);
      const chart = radar(card, dimensions, mostSimilar(card, this.scored), dimensionsSource);
      // Where the facts end. It takes no room in the column, so nothing else moves.
      chart.style.top = `${(card.children.length > 0 ? FACTS.top : FACTS.top + rows * FACTS.row) - 36}px`;
      body.append(chart);
    }
    element.append(head, body);
    // The topic itself is always the whole, so its bar would say nothing.
    if (parent && card.share !== undefined) {
      const bar = make('card-bar');
      bar.style.setProperty('--share', String(card.share));
      element.append(bar);
    }

    const view: CardView = { card, parent, element, detail: 0, rows, factsShown: false, chartNeeds: needs, chartShown: false, shown: false };
    this.views.push(view);
    this.host.append(element);
    for (const child of card.children) this.add(child, view, depth + 1);
  }
}
