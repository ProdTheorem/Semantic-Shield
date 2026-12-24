import type { Card } from '../content/content';
import { FACTS } from '../layout/detail';
import type { Extra } from '../layout/layout';
import { factRows, facts } from './extras';
import { make } from './make';

/** What the usual sizes leave room for: a title row, one line of summary and three of detail. */
const USUAL = { title: 36, summary: 22, detail: 66 };

/**
 * Finds how much more room each card needs for its text, by letting the browser wrap all of it once,
 * out of sight. The width of the text goes by the window, so this only changes with the window.
 */
export function measureText(root: Card, host: HTMLElement): Map<string, Extra> {
  const ruler = make('ruler');
  ruler.ariaHidden = 'true';
  const parts: { card: Card; head: HTMLElement; summary: HTMLElement; detail: HTMLElement; facts: HTMLElement }[] = [];
  const add = (card: Card): void => {
    const head = make('card-head');
    // Room for a label even if this card has none, because all rows are equally high.
    head.append(make('card-title', card.title), make('card-label', card.label ?? '0'));
    const body = make('card-body');
    const part = {
      card,
      head,
      summary: make('card-summary', card.summary),
      detail: make('card-detail', card.detail),
      facts: facts(card),
    };
    body.append(part.summary, part.detail, part.facts);
    ruler.append(head, body);
    parts.push(part);
    card.children.forEach(add);
  };
  add(root);
  host.append(ruler);

  const title = Math.max(0, ...parts.map(({ head }) => head.offsetHeight - USUAL.title));
  const extras = new Map<string, Extra>();
  for (const { card, summary, detail, facts } of parts) {
    const more = summary.offsetHeight - USUAL.summary;
    const rows = factRows(card);
    extras.set(card.id, {
      title,
      summary: title + Math.max(0, more),
      text: title + Math.max(0, more + detail.offsetHeight - USUAL.detail),
      facts: rows === 0 ? 0 : Math.max(0, facts.offsetHeight - rows * FACTS.row),
    });
  }
  ruler.remove();
  return extras;
}
