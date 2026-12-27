import type { Card } from '../content/content';
import { Addresses, insideOf, nextStep, pageTitle, samePlace, type Choice } from '../navigation/address';
import type { Place } from '../navigation/navigator';

/** What the browser keeps with each history entry. Only addresses, so it survives a reload. */
interface Entry {
  /** The entry before this one, when this app made both. */
  previous?: string | undefined;
  /** Where Escape returns to from here. */
  cameFrom?: string | undefined;
}

const APP = 'Semantic-Shield';

const entry = (): Entry => {
  const { previous, cameFrom } = (history.state ?? {}) as Record<string, unknown>;
  return {
    previous: typeof previous === 'string' ? previous : undefined,
    cameFrom: typeof cameFrom === 'string' ? cameFrom : undefined,
  };
};

type Go = (to: Place, cameFrom: Place | undefined) => void;

/** Keeps the web address, the browser's history and the page title in step with where you are. */
export class AddressBar {
  private readonly addresses: Addresses;
  private readonly titles = new Map<string, string>();
  private shown: Place;
  private chosen: Choice | undefined;
  /** Set between asking the browser to go back and its answer. The cards are already there. */
  private returning: { at: Place; from: string | undefined; byLink: boolean } | undefined;

  /**
   * `known` is false when the address asks for a topic that is not the one on screen. `view` is how the
   * topic is shown now, which every address says but which is no place of its own. `visit` moves to a place, and `arrived` is told about one the cards are already at.
   */
  constructor(
    private readonly topic: string,
    private readonly root: Card,
    private readonly known: boolean,
    private readonly view: () => string,
    private readonly visit: Go,
    private readonly arrived: Go,
  ) {
    this.addresses = new Addresses(root);
    const collect = (card: Card): void => {
      this.titles.set(card.id, card.title);
      card.children.forEach(collect);
    };
    collect(root);
    this.shown = { id: root.id, level: 0 };
  }

  /** Where to start. Call once. */
  open(): { at: Place; cameFrom: Place | undefined } {
    // The cards glide back themselves. The browser would also jump to an old scroll position.
    history.scrollRestoration = 'manual';
    window.addEventListener('popstate', () => this.changed());
    if (this.known) this.follow();
    else this.show(this.shown);
    return { at: this.shown, cameFrom: this.cameFrom() };
  }

  /** Call when the topic is shown another way. */
  viewChanged(): void {
    this.replace(this.shown, entry());
  }

  /** The next time the cards come to rest, this card was meant, and not only pointed at. */
  choose(card: Choice): void {
    this.chosen = card;
  }

  /** Call when the cards have come to rest, never while they move. */
  settle(now: Place, wayBack: Place | undefined, chosen = this.chosen): void {
    if (this.returning) return;
    const { previous, cameFrom } = entry();
    const before = previous === undefined ? undefined : this.addresses.read(previous);
    const next = nextStep({ shown: this.shown, previous: before, now, chosen });
    this.chosen = undefined;
    if (next.kind === 'stay') return;
    if (next.kind === 'push') next.leaving = this.tidy(next.leaving);
    const from = wayBack && this.addresses.write(wayBack);
    if (next.kind === 'back') {
      this.returning = { at: next.at, from, byLink: chosen?.byLink === true };
      history.back();
      return;
    }
    if (next.kind === 'push') {
      if (!samePlace(next.leaving, this.shown)) this.replace(next.leaving, { previous, cameFrom });
      history.pushState({ previous: this.addresses.write(next.leaving), cameFrom: from }, '', this.url(next.at));
      this.show(next.at);
    } else {
      this.replace(next.at, { previous, cameFrom: from });
    }
  }

  /** The person used Back or Forward or typed an address, or `settle` went back. */
  private changed(): void {
    const { returning } = this;
    this.returning = undefined;
    this.follow();
    // An entry can be from before the view was changed. You keep the view you are using.
    if (location.search !== '' && this.url(this.shown) !== `${location.search}${location.hash}`) this.viewChanged();
    if (!returning || insideOf(this.shown) !== insideOf(returning.at)) {
      this.chosen = undefined;
      this.visit(this.shown, this.cameFrom());
      return;
    }
    // Back along a link, perhaps one from before a reload: only the entry may know the link before it.
    if (returning.byLink && returning.from === undefined) this.arrived(returning.at, this.cameFrom());
    // Otherwise you are the one who knows best where you are and where Escape goes.
    else this.replace(returning.at, { ...entry(), cameFrom: returning.from });
  }

  /** Takes over what the address says, and corrects one that does not match a card exactly. */
  private follow(): void {
    const text = location.hash.slice(1);
    const place = this.addresses.read(text);
    if (text !== '' && this.url(place) !== `${location.search}${location.hash}`) this.replace(place, entry());
    this.show(place);
  }

  private replace(place: Place, state: Entry): void {
    const at = this.tidy(place);
    history.replaceState(state, '', this.url(at));
    this.show(at);
  }

  /** Only a list has a card in focus. From the whole galaxy no card is closer than another. */
  private tidy(place: Place): Place {
    return this.view() === 'galaxy' && place.level === 0 ? { id: this.root.id, level: 0 } : place;
  }

  private show(place: Place): void {
    this.shown = place;
    // The bare address is the front page, and keeps its own name.
    const front = location.search === '' && place.id === this.root.id;
    const title = (id: string): string => this.titles.get(id) ?? '';
    document.title = front ? APP : pageTitle(title(place.id), title(this.root.id), APP);
  }

  private cameFrom(): Place | undefined {
    const { cameFrom } = entry();
    return cameFrom === undefined ? undefined : this.addresses.read(cameFrom);
  }

  /** Only the topic, the view and the card, so nothing private can end up in a shared address. */
  private url(place: Place): string {
    // Encoded the way the browser does it, so it can be compared with `location`.
    const card = encodeURI(this.addresses.write(place));
    // The galaxy is what you get when nothing is said.
    const view = this.view() === 'galaxy' ? '' : `&view=${this.view()}`;
    return `?topic=${encodeURIComponent(this.topic)}${view}${card && `#${card}`}`;
  }
}
