import type { Card } from './content';
import { kind, unknownFields } from './fields';

export const MAX_LINKS = 3;

/** A reason is read beside a name, in a narrow space. */
const MAX_WHY = 60;

/** One link as the author wrote it: the key of the other card, and why they are related. */
interface Link {
  to: string;
  why?: string;
}

/** What the author wrote about links on one card, before the names are looked up. */
export interface Wanted {
  card: Card;
  key: string | undefined;
  links: Link[];
}

/** Reads and checks the `key` and `links` of one card. */
export function readLinks(source: Record<string, unknown>, card: Card): Wanted {
  const { key, links = [] } = source;
  const name = `Card ${card.id} ("${card.title}")`;
  if (key !== undefined && (typeof key !== 'string' || key.trim() === '')) {
    throw new Error(`Card ${card.id}: key must be a word or short name`);
  }
  if (!Array.isArray(links)) throw new Error(`${name}: links must be a list of keys, not ${kind(links)}`);
  if (links.length > MAX_LINKS) throw new Error(`Card ${card.id}: has more than ${MAX_LINKS} links`);
  const read = links.map((link: unknown, index) => readLink(link, `${name}, link ${index + 1}`));
  if (new Set(read.map(({ to }) => to)).size < read.length) {
    throw new Error(`Card ${card.id}: links to the same card twice`);
  }
  return { card, key, links: read };
}

function readLink(raw: unknown, place: string): Link {
  if (typeof raw === 'string') return { to: raw };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${place}: must be a key or { "to": key, "why": reason }, not ${kind(raw)}`);
  }
  const source = raw as Record<string, unknown>;
  // First, so that "wy" is reported as a misspelling and not as a missing reason.
  const unknown = unknownFields(source, ['to', 'why']);
  if (unknown) throw new Error(`${place}: ${unknown}`);
  const { to, why } = source;
  if (typeof to !== 'string' || to.trim() === '') throw new Error(`${place}: needs "to", the key of the other card`);
  if (why === undefined) throw new Error(`${place}: needs a why, or write the key alone`);
  if (typeof why !== 'string') throw new Error(`${place}: why must be text, not ${kind(why)}`);
  if (why.trim() === '') throw new Error(`${place}: why is empty`);
  if (why.length > MAX_WHY) throw new Error(`${place}: why is longer than ${MAX_WHY} characters`);
  return { to, why };
}

/** Turns keys into card ids, and tells every target which cards point to it (backlinks). */
export function connect(all: readonly Wanted[]): void {
  const byKey = new Map<string, Card>();
  for (const { card, key } of all) {
    if (key === undefined) continue;
    const other = byKey.get(key);
    if (other) throw new Error(`Card ${card.id}: key "${key}" is already used by card ${other.id}`);
    byKey.set(key, card);
  }
  for (const { card, links } of all) {
    for (const { to: key, why } of links) {
      const target = byKey.get(key);
      if (!target) throw new Error(`Card ${card.id} ("${card.title}") links to "${key}", but no card has that key`);
      if (target === card) throw new Error(`Card ${card.id}: links to itself`);
      card.links.push(target.id);
      target.backlinks.push(card.id);
      if (why !== undefined) {
        // A card's own reason wins over the one written at the other end.
        card.reasons[target.id] = why;
        target.reasons[card.id] ??= why;
      }
    }
  }
  // Two cards that point at each other need one connection, not two.
  for (const { card } of all) card.backlinks = card.backlinks.filter((id) => !card.links.includes(id));
}
