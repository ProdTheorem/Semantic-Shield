import type { Card } from '../content/content';
import { detailFor, factsFit, type Detail } from '../layout/detail';
import { NO_EXTRA, type Box, type Extra } from '../layout/layout';
import { factRows, facts, figure, headColumns, icon, linkCounts, spark } from './extras';
import { make } from './make';

export interface CardView {
  card: Card;
  parent: CardView | undefined;
  element: HTMLElement;
  detail: Detail;
  /** Lines of facts, 0 when it has none, and whether they show. */
  rows: number;
  factsShown: boolean;
  /** Room its text needs beyond the usual, in a narrow window. */
  extra: Extra;
  shown: boolean;
}

/** Draws the cards. All cards sit side by side in the page and are only moved and resized. */
export class Stage {
  private readonly views: CardView[] = [];

  constructor(
    private readonly host: HTMLElement,
    root: Card,
  ) {
    this.add(root, undefined, 0);
  }

  /** Call when the text wraps differently, before the next `draw`. */
  reserve(extras: ReadonlyMap<string, Extra>): void {
    for (const view of this.views) view.extra = extras.get(view.card.id) ?? NO_EXTRA;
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
      const detail = detailFor(box.height, view.detail, view.card.children.length, view.extra);
      if (detail !== view.detail) {
        view.detail = detail;
        dataset.detail = String(detail);
      }
      const factsShown = factsFit(box.height, view.rows, view.factsShown, view.extra);
      if (factsShown !== view.factsShown) {
        view.factsShown = factsShown;
        dataset.facts = String(factsShown);
      }
      dataset.focus = String(view.card.id === focusId);
      dataset.inner = String(view.parent?.card.id === focusId);
      dataset.outer = String(view.card.children.some((child) => child.id === focusId));
      style.transform = `translate(${box.x}px, ${box.y}px)`;
      style.width = `${box.width}px`;
      style.height = `${box.height}px`;
    }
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
    if (card.kind) head.append(icon(card.kind));
    head.append(make('card-title', card.title));
    const chart = spark(card);
    if (chart) head.append(chart);
    head.append(...linkCounts(card));
    head.append(make('card-label', card.label));
    const body = make('card-body');
    body.append(make('card-summary', card.summary), make('card-detail', card.detail));
    const rows = factRows(card);
    if (rows > 0) body.append(facts(card));
    if (card.children.length === 0) {
      const large = figure(card.label);
      // The same label is read beside the title.
      large.ariaHidden = 'true';
      body.append(large);
    }
    element.append(head, body);
    // The topic itself is always the whole, so its bar would say nothing.
    if (parent && card.share !== undefined) {
      const bar = make('card-bar');
      bar.style.setProperty('--share', String(card.share));
      element.append(bar);
    }

    const view: CardView = { card, parent, element, detail: 0, rows, factsShown: false, extra: NO_EXTRA, shown: false };
    this.views.push(view);
    this.host.append(element);
    for (const child of card.children) this.add(child, view, depth + 1);
  }
}
