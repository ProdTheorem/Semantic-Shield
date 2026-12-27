import type { Card } from './content';

const MOST = 8;

/** Lower-case words without accents, so that "slawinski" finds Sławiński. */
const wordsOf = (text: string): string[] =>
  text.toLowerCase().replace(/ł/g, 'l').replace(/ø/g, 'o').normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The cards inside a topic that someone may mean, the best first. Every word typed has to begin a word
 * of the title, or else of the title and summary together, where for example an author is named.
 */
export function findCards(root: Card, typed: string): Card[] {
  const wanted = wordsOf(typed);
  if (wanted.length === 0) return [];
  const all: Card[] = [];
  const collect = (card: Card): void => {
    all.push(...card.children);
    card.children.forEach(collect);
  };
  collect(root);
  /** 0 is the best: the title begins like this. */
  const rank = ({ title, summary }: Card): number => {
    const words = wordsOf(title);
    const has = (among: string[]): boolean => wanted.every((want) => among.some((word) => word.startsWith(want)));
    if (words.join(' ').startsWith(wanted.join(' '))) return 0;
    if (has(words)) return 1;
    return has([...words, ...wordsOf(summary)]) ? 2 : 3;
  };
  return all
    .map((card) => ({ card, rank: rank(card) }))
    .filter((found) => found.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST)
    .map(({ card }) => card);
}
