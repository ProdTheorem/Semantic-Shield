import type { Place } from './navigator';

/**
 * What a place is called in the web address, and which moves the browser's history remembers.
 *
 * `four-key-scenes/bridge` is inside that card. `four-key-scenes/~bridge` is in the list around it,
 * with that card in focus, which is where a link takes you. Nothing here touches the browser.
 */

/** What an address needs to know about a card. */
export interface Named {
  id: string;
  title: string;
  /** Chosen by the author and unique in the topic, so it is still right when the title changes. */
  key?: string;
  children: Named[];
}

/** Marks the last card in an address as in focus, seen from the list around it. */
const IN_FOCUS = '~';

/** Lower-case letters and digits with dashes in between. Accents go, letters of any alphabet stay. */
export function slug(text: string): string {
  const plain = text.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC');
  const words = plain.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}\p{M}]+/gu);
  return words?.join('-') ?? 'card';
}

const depthOf = (id: string): number => id.split('.').length - 1;

const within = (id: string, outer: string): boolean => id === outer || id.startsWith(`${outer}.`);

/** The card you are inside, which is the one around the card in focus. */
export const insideOf = ({ id, level }: Place): string => id.split('.', level + 1).join('.');

export const samePlace = (a: Place, b: Place): boolean => a.id === b.id && a.level === b.level;

/** Gives the cards of one topic their names, and finds places by them. */
export class Addresses {
  private readonly cards: Named[] = [];
  /** By id, the name of a card among the cards beside it. */
  private readonly names = new Map<string, string>();

  constructor(private readonly root: Named) {
    this.collect(root);
  }

  /** The part of the web address after `#`. Empty for the whole topic. */
  write(place: Place): string {
    const steps = place.id.split('.').map((_, depth, all) => this.names.get(all.slice(0, depth + 1).join('.')) ?? '');
    const last = steps.pop() ?? '';
    if (steps.length === 0) return '';
    return [...steps.slice(1), (place.level < steps.length ? IN_FOCUS : '') + last].join('/');
  }

  /** The place an address names, or the closest one around it that still exists. */
  read(address: string): Place {
    let card = this.root;
    let found = true;
    const steps = decode(address).split('/').filter((step) => step !== '');
    for (const step of steps) {
      const next = this.find(slug(step), card);
      // A card on the way may have been renamed, so the ones further in are still looked for.
      found = next !== undefined;
      card = next ?? card;
    }
    const inFocus = found && card !== this.root && steps.at(-1)?.startsWith(IN_FOCUS);
    return { id: card.id, level: depthOf(card.id) - (inFocus ? 1 : 0) };
  }

  private find(name: string, inside: Named): Named | undefined {
    const only = (matches: Named[]): Named | undefined => (matches.length === 1 ? matches[0] : undefined);
    return (
      inside.children.find(({ id }) => this.names.get(id) === name) ??
      inside.children.find(({ title }) => slug(title) === name) ??
      // Moved somewhere else. Only when there is no doubt about which card is meant.
      only(this.cards.filter(({ key }) => key !== undefined && slug(key) === name)) ??
      only(this.cards.filter(({ id, title }) => id !== inside.id && within(id, inside.id) && slug(title) === name))
    );
  }

  private collect(card: Named): void {
    this.cards.push(card);
    const own = card.children.map(({ key, title }) => slug(key ?? title));
    const taken = new Set<string>();
    card.children.forEach((child, index) => {
      const name = own[index] ?? '';
      let free = name;
      // The second card with a name gets a number, unless another card is really called that.
      for (let count = 2; taken.has(free) || (free !== name && own.includes(free)); count++) free = `${name}-${count}`;
      taken.add(free);
      this.names.set(child.id, free);
      this.collect(child);
    });
  }
}

function decode(address: string): string {
  try {
    return decodeURIComponent(address);
  } catch {
    // Cut off in the middle of a letter, for example. The names that are whole can still be found.
    return address;
  }
}

/** A card the person chose with a link or the arrow keys, and not by only pointing at it. */
export interface Choice {
  id: string;
  byLink: boolean;
}

export interface Move {
  /** The place the current history entry stands for. */
  shown: Place;
  /** The place of the entry before it, if this app made the current one. */
  previous?: Place | undefined;
  /** Where the cards have come to rest. */
  now: Place;
  chosen?: Choice | undefined;
}

export type HistoryStep =
  | { kind: 'stay' }
  | { kind: 'replace'; at: Place }
  /** `leaving` is what the current entry should say from now on: the card you left from. */
  | { kind: 'push'; at: Place; leaving: Place }
  | { kind: 'back'; at: Place };

/**
 * Decides what a finished move does to the browser's history.
 * - Entering or leaving a level, or following a link, adds an entry.
 * - Choosing another card in the same list replaces the current one.
 * - Pointing at a card does nothing.
 * - Going back to where the entry before this one is uses that entry, so moving in and out of cards
 *   does not fill the history, and Escape and the Back button agree.
 */
export function nextStep({ shown, previous, now, chosen }: Move): HistoryStep {
  const here = insideOf(now);
  const was = insideOf(shown);
  const picked = now.id === chosen?.id;
  // The card in focus counts when it was chosen, or when you have just come out of it.
  const meant = now.id === here || picked || within(was, now.id);
  const at = meant ? now : { id: here, level: now.level };
  const byLink = picked && chosen?.byLink === true;

  if (samePlace(at, shown)) return { kind: 'stay' };
  if (here === was && !byLink) return picked && now.id !== here ? { kind: 'replace', at } : { kind: 'stay' };
  if (previous && (byLink ? samePlace(previous, at) : insideOf(previous) === here)) return { kind: 'back', at };
  const level = depthOf(was);
  // Someone who follows a link leaves from the card it is on, which is already shown.
  const deeper = !byLink && here !== was && within(here, was);
  const leaving = deeper ? { id: insideOf({ id: here, level: level + 1 }), level } : shown;
  return { kind: 'push', at, leaving };
}

/** What the browser tab is called: the card, then the topic. */
export function pageTitle(card: string, topic: string, app: string): string {
  return [...new Set(card === topic ? [topic, app] : [card, topic])].join(' · ');
}
