import type { Card } from '../content/content';
import { inWords } from './radar';

/** Joins parts into sentences. The last has no full stop, because what follows starts with one. */
const sentences = (parts: (string | undefined)[]): string =>
  parts
    .filter((part) => part !== undefined && part !== '')
    .map((part) => (/[.?!]$/.test(String(part)) ? part : `${part}.`))
    .join(' ')
    .replace(/\.$/, '');

const named = ({ title, label }: Card): string => (label === undefined ? title : `${title}, ${label}`);

/** What an open card shows besides its text: how many cards, or its measured lines and source. */
function contents({ children, measures = [], source }: Card): string {
  if (children.length > 0) return `${children.length} ${children.length === 1 ? 'card' : 'cards'} inside`;
  return sentences([
    measures.map(({ name, label }) => `${name}: ${label}`).join(', '),
    source === undefined ? undefined : `Source: ${source}`,
  ]);
}

export interface Spot {
  /** The card you are in. */
  inside: Card;
  /** The card that is chosen in it, if any. */
  chosen: Card | undefined;
  /** What can be done from here, as links and ways back. Starts with its own full stop. */
  more: string;
  /** When the chosen card is, in a view that shows it. */
  when?: string;
  /** The name of the view, right after choosing it. */
  view?: string;
  /** What the topic compares its cards on. */
  dimensions?: readonly string[] | undefined;
}

/** What to say on arriving at a spot, leaving out what was said on arriving at the one before. */
export function spoken({ inside, chosen, more, when = '', view, dimensions }: Spot, before?: Spot): string {
  const card = chosen ?? inside;
  const known = before !== undefined && (before.chosen ?? before.inside) === card;
  const text = known ? [] : [card.summary, card.detail];
  // Moving along a list, the list does not have to be named again for every card.
  const place = chosen && (known || before?.inside !== inside) ? `${inside.title}: ` : '';
  const opened = !chosen && (!known || before?.inside !== inside);
  const name = known ? card.title + (opened ? ', open' : '') : named(card);
  const scores = inside.scores && dimensions ? inWords(dimensions, inside.scores.values) : undefined;
  return sentences([view, place + name, when, ...text, opened ? contents(inside) : undefined, opened ? scores : undefined]) + more;
}

/** Tells a screen reader about the card you arrive at, and keeps the cards you are inside out of its way. */
export class ScreenReader {
  private before: Spot | undefined;
  private behind = '';

  constructor(
    private readonly status: HTMLElement,
    private readonly stage: HTMLElement,
  ) {}

  say(spot: Spot): void {
    const { before } = this;
    if (before && before.inside === spot.inside && before.chosen === spot.chosen && before.more === spot.more && spot.view === undefined) return;
    this.before = spot;
    this.status.textContent = spoken(spot, before);
  }

  /**
   * A card you have gone through is completely covered by the one you are in, but still in the page.
   * Cards are side by side there, so hiding one does not hide the cards inside it.
   */
  hideBehind(path: readonly { id: string }[]): void {
    const covered = path.slice(0, -1).map(({ id }) => id);
    if (covered.join() === this.behind) return;
    this.behind = covered.join();
    for (const card of this.stage.querySelectorAll<HTMLElement>('.card')) {
      card.ariaHidden = covered.includes(card.dataset.id ?? '') ? 'true' : null;
    }
  }
}
