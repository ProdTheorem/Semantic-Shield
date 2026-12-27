import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent, type Card } from '../content/content';
import type { Shape } from './layout';
import { placeCards, PORTRAIT, type Places, type Spot } from './places';

type Links = (readonly [string, string])[];

const folder = new URL('../../content/', import.meta.url);
const topics = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .map((file) => {
    const root = loadContent(JSON.parse(readFileSync(new URL(file, folder), 'utf8')));
    const cards = new Map<string, Card>();
    const walk = (card: Card): void => {
      cards.set(card.id, card);
      card.children.forEach(walk);
    };
    walk(root);
    const links = [...cards.values()].flatMap((card) => card.links.map((to) => [card.id, to] as const));
    // Roughly what the titles take in the engine's own font.
    const widthOf = (id: string): number => (cards.get(id)?.title.length ?? 0) * 7.4 + 80;
    return { file, root, cards, links, widthOf };
  });

const card = (id: string, ...children: Shape[]): Shape => ({ id, children });
const leaves = (id: string, count: number): Shape[] => Array.from({ length: count }, (_, i) => card(`${id}.${i}`));
const wide = (): number => 140;

const mainOf = (id: string): string => id.split('.').slice(0, 2).join('.');

/** The space between two spots, along whichever direction separates them most. */
const space = (a: Spot, b: Spot): number =>
  Math.max(
    Math.abs(a.x - b.x) - (a.width + b.width) / 2,
    Math.abs(a.y - b.y) - (a.height + b.height) / 2,
  );

function crowded({ spots }: Places): string[] {
  const found: string[] = [];
  const all = [...spots];
  all.forEach(([a, first], i) => {
    for (const [b, second] of all.slice(i + 1)) {
      const needed = first.depth === 1 || second.depth === 1 || mainOf(a) !== mainOf(b) ? 24 : 6;
      if (space(first, second) < needed - 0.001) found.push(`${a} and ${b}`);
    }
  });
  return found;
}

function check(root: Shape, links: Links, widthOf: (id: string) => number): Places {
  const places = placeCards(root, links, widthOf);
  const ids: string[] = [];
  const walk = (shape: Shape): void => {
    ids.push(shape.id);
    shape.children.forEach(walk);
  };
  root.children.forEach(walk);

  expect([...places.spots.keys()].sort()).toEqual(ids.sort());
  expect(crowded(places)).toEqual([]);
  const { x, y, width, height } = places.bounds;
  for (const spot of places.spots.values()) {
    expect(spot.x - spot.width / 2).toBeGreaterThanOrEqual(x - 0.001);
    expect(spot.x + spot.width / 2).toBeLessThanOrEqual(x + width + 0.001);
    expect(spot.y - spot.height / 2).toBeGreaterThanOrEqual(y - 0.001);
    expect(spot.y + spot.height / 2).toBeLessThanOrEqual(y + height + 0.001);
  }
  return places;
}

/** How far the links between main cards have to reach, all together. */
function reach({ spots }: Places, links: Links): number {
  return links.reduce((sum, [from, to]) => {
    const a = spots.get(mainOf(from));
    const b = spots.get(mainOf(to));
    return a && b ? sum + Math.hypot(a.x - b.x, a.y - b.y) : sum;
  }, 0);
}

describe.each(topics)('placeCards on $file', ({ root, links, widthOf }) => {
  it('gives every card a place of its own, with room around it', () => {
    check(root, links, widthOf);
  });

  it('sizes main cards and dots as agreed', () => {
    for (const [id, spot] of placeCards(root, links, widthOf).spots) {
      expect(spot.depth).toBe(id.split('.').length - 1);
      const dot = spot.depth === 2 ? 12 : 8;
      expect([spot.width, spot.height]).toEqual(spot.depth === 1 ? [widthOf(id), 38] : [dot, dot]);
    }
  });

  it('surrounds each main card with its dots, above and below as well as beside', () => {
    const { spots } = placeCards(root, links, widthOf);
    const dots = [...spots].filter(([, spot]) => spot.depth === 2);
    // A topic without cards inside its main cards has no dots.
    if (dots.length === 0) return;
    const rise = dots.map(([id, spot]) => spot.y - (spots.get(mainOf(id))?.y ?? 0));
    expect(rise.filter((y) => y < -40).length).toBeGreaterThan(dots.length / 5);
    expect(rise.filter((y) => y > 40).length).toBeGreaterThan(dots.length / 5);
  });

  it('gives the same result every time', () => {
    expect(placeCards(root, links, widthOf)).toEqual(placeCards(root, links, widthOf));
  });

  it('never lets links end up longer than they would be without them', () => {
    // Equal is possible: reading order can already be the shortest.
    const without = reach(placeCards(root, [], widthOf), links);
    expect(reach(placeCards(root, links, widthOf), links)).toBeLessThanOrEqual(without);
  });

  it('is quick enough to run when a topic opens', () => {
    // The aim is under 50 ms; the limit is far higher so that a busy machine does not fail the test.
    const start = performance.now();
    placeCards(root, links, widthOf);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

it.each([4, 5, 6, 7, 9, 12, 30])('scatters %i main cards into a landscape, never a row or a column', (count) => {
  const topic = card('0', ...Array.from({ length: count }, (_, i) => card(`0.${i}`, ...leaves(`0.${i}`, i % 5))));
  const { width, height } = check(topic, [], wide).bounds;
  expect(width / height).toBeGreaterThan(1.4);
  expect(width / height).toBeLessThan(1.9);
});

it.each(topics)('keeps $file between 1.4 and 1.9 times as wide as high', ({ root, links, widthOf }) => {
  const { width, height } = placeCards(root, links, widthOf).bounds;
  expect(width / height).toBeGreaterThan(1.4);
  expect(width / height).toBeLessThan(1.9);
});

it('shortens the links of the topics, taken together', () => {
  const total = (linked: boolean): number =>
    topics.reduce((sum, { root, links, widthOf }) => sum + reach(placeCards(root, linked ? links : [], widthOf), links), 0);
  expect(total(true)).toBeLessThan(total(false) * 0.95);
});

it('brings two linked groups together', () => {
  const root = card('0', ...leaves('0', 6));
  const links: Links = [['0.0', '0.5']];
  expect(reach(placeCards(root, links, wide), links)).toBeLessThan(reach(placeCards(root, [], wide), links));
});

describe('placeCards on unusual topics', () => {
  it('has nothing to place for a topic with only itself', () => {
    expect(placeCards(card('0'), [], wide)).toEqual({ spots: new Map(), bounds: { x: 0, y: 0, width: 0, height: 0 } });
  });

  it('places a single main card', () => {
    const places = check(card('0', card('0.0')), [], wide);
    expect(places.bounds).toMatchObject({ width: 140, height: 38 });
  });

  it('places one main card with dots, nested deeply', () => {
    const deep = card('0.0.0', card('0.0.0.0', card('0.0.0.0.0', ...leaves('0.0.0.0.0.0', 1))));
    check(card('0', card('0.0', deep, card('0.0.1'))), [], wide);
  });

  it('fits forty cards inside one card', () => {
    check(card('0', card('0.0', ...leaves('0.0', 40)), card('0.1')), [['0.0.3', '0.1']], wide);
  });

  it('fits forty cards inside one dot', () => {
    check(card('0', card('0.0', card('0.0.0', ...leaves('0.0.0', 40)), card('0.0.1'))), [], wide);
  });

  it('copes with many main cards', () => {
    check(card('0', ...leaves('0', 30)), [['0.0', '0.29']], wide);
  });

  it('stays quick with forty main cards that are all linked', () => {
    const root = card('0', ...leaves('0', 40));
    const links: Links = Array.from({ length: 120 }, (_, i) => [`0.${i % 40}`, `0.${(i * 7 + 11) % 40}`]);
    const start = performance.now();
    check(root, links, wide);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('ignores links to the topic itself, to unknown cards and within one card', () => {
    const root = card('0', card('0.0', ...leaves('0.0', 2)), card('0.1'));
    const odd: Links = [['0', '0.1'], ['0.0', 'nowhere'], ['0.0.0', '0.0.1']];
    expect(placeCards(root, odd, wide)).toEqual(placeCards(root, [], wide));
  });
});

it.each([12, 28])('makes %i main cards a picture that fits an upright phone', (count) => {
  const topic = card('0', ...Array.from({ length: count }, (_, i) => card(`0.${i}`)));
  const { spots, bounds } = placeCards(topic, [], wide, PORTRAIT);
  expect(bounds.width / bounds.height).toBeLessThan(1);
  const all = [...spots.values()];
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      const clear = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2;
      expect(clear).toBe(true);
    }
  }
});

it('puts linked cards beside each other, also in a topic with many cards', () => {
  const topic = topics.find(({ file }) => file === 'movies-and-books.json');
  if (!topic) throw new Error('Movies and books is gone');
  const { spots } = placeCards(topic.root, topic.links, topic.widthOf);
  const linked = new Set(topic.links.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));
  const beside = [...spots].filter(([id, from]) => {
    const [nearest] = [...spots]
      .filter(([other]) => other !== id)
      .sort(([, a], [, b]) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    return nearest !== undefined && linked.has(`${id} ${nearest[0]}`);
  });
  // For at least half of them the closest card is a linked one. It was 5 when the layout stopped trying too early, and is 17.
  expect(beside.length).toBeGreaterThanOrEqual(topic.root.children.length / 2);
});
