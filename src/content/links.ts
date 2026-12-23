import type { Card } from './content';

export const MAX_LINKS = 3;

/** What the author wrote about links on one card, before the names are looked up. */
export interface Wanted {
  card: Card;
  key: string | undefined;
  links: string[];
}

/** Reads and checks the `key` and `links` of one card. */
export function readLinks(source: Record<string, unknown>, card: Card): Wanted {
  const { key, links = [] } = source;
  if (key !== undefined && (typeof key !== 'string' || key.trim() === '')) {
    throw new Error(`Card ${card.id}: key must be a word or short name`);
  }
  if (!Array.isArray(links) || !links.every((link) => typeof link === 'string')) {
    throw new Error(`Card ${card.id}: links must be a list of keys`);
  }
  if (links.length > MAX_LINKS) throw new Error(`Card ${card.id}: has more than ${MAX_LINKS} links`);
  if (new Set(links).size < links.length) throw new Error(`Card ${card.id}: links to the same card twice`);
  return { card, key, links };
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
    for (const key of links) {
      const target = byKey.get(key);
      if (!target) throw new Error(`Card ${card.id} ("${card.title}") links to "${key}", but no card has that key`);
      if (target === card) throw new Error(`Card ${card.id}: links to itself`);
      card.links.push(target.id);
      target.backlinks.push(card.id);
    }
  }
  // Two cards that point at each other need one connection, not two.
  for (const { card } of all) card.backlinks = card.backlinks.filter((id) => !card.links.includes(id));
}
