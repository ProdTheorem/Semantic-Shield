import type { Card } from './content';
import { kind, unknownFields } from './fields';

export const MAX_LINKS = 3;

/** A reason is read beside a name, in a narrow space. */
const MAX_WHY = 60;
/** Each has a line of its own to tell it apart, and more than three would look alike. */
export const MAX_SORTS = 3;
const MAX_SORT = 14;

/** One link as the author wrote it: the key of the other card, and why they are related. */
interface Link {
  to: string;
  why?: string;
  sort?: string;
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
  const unknown = unknownFields(source, ['to', 'why', 'sort']);
  if (unknown) throw new Error(`${place}: ${unknown}`);
  const { to, why, sort } = source;
  if (typeof to !== 'string' || to.trim() === '') throw new Error(`${place}: needs "to", the key of the other card`);
  if (sort !== undefined && typeof sort !== 'string') throw new Error(`${place}: sort must be text, not ${kind(sort)}`);
  if (why === undefined) throw new Error(`${place}: needs a why, or write the key alone`);
  if (typeof why !== 'string') throw new Error(`${place}: why must be text, not ${kind(why)}`);
  if (why.trim() === '') throw new Error(`${place}: why is empty`);
  if (why.length > MAX_WHY) throw new Error(`${place}: why is longer than ${MAX_WHY} characters`);
  return { to, why, ...(sort === undefined ? {} : { sort }) };
}

/** Reads the names a topic gives to its sorts of link. */
export function readLinkSorts({ linkSorts }: Record<string, unknown>, name: string, top: boolean): { linkSorts?: string[] } {
  if (linkSorts === undefined) return {};
  if (!top) throw new Error(`${name}: linkSorts only works on the top card`);
  if (!Array.isArray(linkSorts) || linkSorts.length < 2 || linkSorts.length > MAX_SORTS) {
    throw new Error(`${name}: linkSorts must be a list of 2 to ${MAX_SORTS} names`);
  }
  for (const sort of linkSorts as unknown[]) {
    if (typeof sort !== 'string' || sort.trim() === '' || sort.length > MAX_SORT) {
      throw new Error(`${name}: every name in linkSorts must be text of at most ${MAX_SORT} characters`);
    }
  }
  if (new Set(linkSorts).size < linkSorts.length) throw new Error(`${name}: linkSorts has the same name twice`);
  return { linkSorts: linkSorts as string[] };
}

/** The place of a link's sort among those of the topic. Where a topic has sorts, every link says which it is. */
function sortOf({ to, sort }: Link, name: string, sorts: readonly string[] | undefined): number | undefined {
  if (!sorts) {
    if (sort !== undefined) throw new Error(`${name}: the link to "${to}" has a sort, which needs linkSorts on the top card`);
    return undefined;
  }
  const at = sort === undefined ? -1 : sorts.indexOf(sort);
  if (at < 0) throw new Error(`${name}: the link to "${to}" needs a sort, one of ${sorts.join(', ')}`);
  return at;
}

/** Turns keys into card ids, and tells every target which cards point to it (backlinks). */
export function connect(all: readonly Wanted[], sorts?: readonly string[]): void {
  const byKey = new Map<string, Card>();
  for (const { card, key } of all) {
    if (key === undefined) continue;
    const other = byKey.get(key);
    if (other) throw new Error(`Card ${card.id}: key "${key}" is already used by card ${other.id}`);
    byKey.set(key, card);
  }
  for (const { card, links } of all) {
    for (const link of links) {
      const { to: key, why } = link;
      const sort = sortOf(link, `Card ${card.id} ("${card.title}")`, sorts);
      const target = byKey.get(key);
      if (!target) throw new Error(`Card ${card.id} ("${card.title}") links to "${key}", but no card has that key`);
      if (target === card) throw new Error(`Card ${card.id}: links to itself`);
      card.links.push(target.id);
      target.backlinks.push(card.id);
      if (sort !== undefined) {
        if ((card.sorts[target.id] ?? sort) !== sort) {
          throw new Error(`Card ${card.id} ("${card.title}") and card ${target.id} link to each other with two different sorts`);
        }
        card.sorts[target.id] = sort;
        target.sorts[card.id] ??= sort;
      }
      if (why !== undefined) {
        // A card's own reason wins over the one written at the other end.
        card.reasons[target.id] = why;
        target.reasons[card.id] ??= why;
      }
    }
  }
  // A named sort reads the same from both ends, so there each link leads both ways.
  if (sorts) for (const { card } of all) card.links.push(...card.backlinks.filter((id) => !card.links.includes(id)));
  // Two cards that point at each other need one connection, not two.
  for (const { card } of all) card.backlinks = card.backlinks.filter((id) => !card.links.includes(id));
}
