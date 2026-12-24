import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent, type Card } from '../content/content';
import { nearby, type Direction } from './nearby';
import { placeCards, type Spot } from './places';

const spot = (x: number, y: number): Spot => ({ x, y, width: 10, height: 10, depth: 1 });

describe('nearby', () => {
  const spots = new Map([['middle', spot(0, 0)], ['ahead', spot(100, 10)], ['aside', spot(60, 80)], ['above', spot(5, -50)]]);

  it('goes to the closest card in that direction, not to one off to the side', () => {
    expect(nearby(spots, 'middle', 'right')).toBe('ahead');
    expect(nearby(spots, 'middle', 'up')).toBe('above');
  });

  it('goes nowhere at the edge', () => {
    expect(nearby(spots, 'above', 'up')).toBeUndefined();
  });

  const folder = new URL('../../content/', import.meta.url);
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
    it(`reaches every card of ${file} from the first one`, () => {
      const root = loadContent(JSON.parse(readFileSync(new URL(file, folder), 'utf8')));
      const links: [string, string][] = [];
      const widths = new Map<string, number>();
      const walk = (card: Card): void => {
        widths.set(card.id, card.title.length * 7.4 + 80);
        for (const to of card.links) links.push([card.id, to]);
        card.children.forEach(walk);
      };
      walk(root);
      const { spots } = placeCards(root, links, (id) => widths.get(id) ?? 0);
      const reached = new Set([root.children[0]?.id ?? '']);
      for (const id of reached) {
        for (const direction of ['up', 'down', 'left', 'right'] satisfies Direction[]) {
          const next = nearby(spots, id, direction);
          if (next !== undefined) reached.add(next);
        }
      }
      expect([...spots.keys()].filter((id) => !reached.has(id))).toEqual([]);
    });
  }
});
