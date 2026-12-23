import { describe, expect, it } from 'vitest';
import pancakes from '../../content/swedish-pancakes.json';
import { loadContent, type Card } from './content';

const text = { title: 'A', summary: 'B', detail: 'C' };
const topic = (...children: object[]) => ({ ...text, children: children.map((child) => ({ ...text, ...child })) });

describe('links', () => {
  it('finds targets by key, at any depth', () => {
    const root = loadContent(topic({ links: ['deep'] }, { children: [{ ...text, key: 'deep' }] }));
    expect(root.children[0]?.links).toEqual(['0.1.0']);
  });

  it('still finds the same card after reordering', () => {
    const from = { title: 'From', links: ['x'] };
    const to = { title: 'To', key: 'x' };
    const linked = (root: Card): string | undefined => {
      const id = root.children.find((card) => card.title === 'From')?.links[0];
      return root.children.find((card) => card.id === id)?.title;
    };
    expect(linked(loadContent(topic(from, to)))).toBe('To');
    expect(linked(loadContent(topic(to, {}, from)))).toBe('To');
  });

  it('works out backlinks', () => {
    const root = loadContent(topic({ links: ['x'] }, { links: ['x'] }, { key: 'x' }));
    expect(root.children[2]?.backlinks).toEqual(['0.0', '0.1']);
    expect(root.children[2]?.links).toEqual([]);
  });

  it('shows two cards that point at each other once on each side', () => {
    const root = loadContent(topic({ key: 'a', links: ['b'] }, { key: 'b', links: ['a'] }));
    expect(root.children.map((card) => [card.links, card.backlinks])).toEqual([[['0.1'], []], [['0.0'], []]]);
  });

  it('connects the butter to the batter and the pan', () => {
    const names = new Map<string, string>();
    let butter: Card | undefined;
    const visit = (card: Card): void => {
      names.set(card.id, card.title);
      if (card.title === 'Butter') butter = card;
      card.children.forEach(visit);
    };
    visit(loadContent(pancakes));
    expect(butter?.links.map((id) => names.get(id))).toEqual(['Eggs and melted butter', 'Heat the pan']);
  });

  it.each([
    ['a missing target', topic({ title: 'Butter', links: ['pan'] }), /Card 0\.0 \("Butter"\) links to "pan"/],
    ['a key used twice', topic({ key: 'x' }, { key: 'x' }), /Card 0\.1: key "x" is already used by card 0\.0/],
    ['a link to itself', topic({ key: 'x', links: ['x'] }), /links to itself/],
    ['the same link twice', topic({ links: ['x', 'x'] }, { key: 'x' }), /same card twice/],
    ['more than three links', topic({ links: ['a', 'b', 'c', 'd'] }), /more than 3 links/],
    ['links that are not a list', topic({ links: 'x' }), /list of keys/],
    ['an empty key', topic({ key: ' ' }), /key must be/],
  ])('rejects %s', (_name, raw, message) => {
    expect(() => loadContent(raw)).toThrow(message);
  });
});
