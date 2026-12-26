import { describe, expect, it } from 'vitest';
import oneSecond from '../../content/one-second.json';
import pancakes from '../../tests/topics/swedish-pancakes.json';
import general from '../../tests/topics/the-general.json';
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

  it('takes a reason with a link, and gives it to both ends', () => {
    const root = loadContent(topic({ links: [{ to: 'x', why: 'Both are slow' }, 'y'] }, { key: 'x' }, { key: 'y' }));
    const [from, x, y] = root.children;
    expect(from?.links).toEqual(['0.1', '0.2']);
    expect(from?.reasons).toEqual({ '0.1': 'Both are slow' });
    expect(x?.reasons).toEqual({ '0.0': 'Both are slow' });
    expect(y?.reasons).toEqual({});
  });

  it('gives each of two cards that point at each other its own reason, or else the other one', () => {
    const own = loadContent(
      topic({ key: 'a', links: [{ to: 'b', why: 'From a' }] }, { key: 'b', links: [{ to: 'a', why: 'From b' }] }),
    );
    expect(own.children.map((card) => card.reasons)).toEqual([{ '0.1': 'From a' }, { '0.0': 'From b' }]);
    for (const links of [[[{ to: 'b', why: 'Only one' }], ['a']], [['b'], [{ to: 'a', why: 'Only one' }]]]) {
      const root = loadContent(topic({ key: 'a', links: links[0] }, { key: 'b', links: links[1] }));
      expect(root.children.map((card) => card.reasons)).toEqual([{ '0.1': 'Only one' }, { '0.0': 'Only one' }]);
    }
  });

  it('allows a reason of 60 characters', () => {
    const why = 'a'.repeat(60);
    expect(loadContent(topic({ links: [{ to: 'x', why }] }, { key: 'x' })).children[0]?.reasons).toEqual({ '0.1': why });
  });

  const bad = (link: unknown) => topic({ title: 'Butter', links: [link] }, { key: 'x' });

  it.each([
    ['a number', 7, /Card 0\.0 \("Butter"\), link 1: must be a key or .*, not a number/],
    ['no "to"', { why: 'Because' }, /link 1: needs "to", the key of the other card/],
    ['an empty "to"', { to: ' ', why: 'Because' }, /link 1: needs "to"/],
    ['no reason', { to: 'x' }, /link 1: needs a why/],
    ['a reason that is not text', { to: 'x', why: 3 }, /link 1: why must be text, not a number/],
    ['an empty reason', { to: 'x', why: ' ' }, /link 1: why is empty/],
    ['a long reason', { to: 'x', why: 'a'.repeat(61) }, /link 1: why is longer than 60 characters/],
    ['a misspelled field', { to: 'x', wy: 'Because' }, /link 1: unknown field "wy" \(did you mean why\?\)/],
  ])('rejects a link with %s', (_name, link, message) => {
    expect(() => loadContent(bad(link))).toThrow(message);
  });

  it('counts links the same whether or not they have a reason', () => {
    const twice = topic({ links: ['x', { to: 'x', why: 'Again' }] }, { key: 'x' });
    expect(() => loadContent(twice)).toThrow(/same card twice/);
  });

  it('has a reason for every link written in the three written topics', () => {
    for (const file of [oneSecond, pancakes, general]) {
      const missing: string[] = [];
      let links = 0;
      const visit = (card: Card): void => {
        links += card.links.length;
        missing.push(...card.links.filter((id) => !card.reasons[id]).map((id) => `${card.title} → ${id}`));
        card.children.forEach(visit);
      };
      visit(loadContent(file));
      expect(links).toBeGreaterThan(0);
      expect(missing).toEqual([]);
    }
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

describe('sorts of link', () => {
  const sorts = ['Same story', 'Same feeling'];
  const sorted = (linkSorts: unknown, link: object, card: object = {}) =>
    loadContent({ ...text, ...(linkSorts === undefined ? {} : { linkSorts }), children: [{ ...text, links: [{ to: 'x', why: 'W', ...link }], ...card }, { ...text, key: 'x' }] });

  it('tells both ends which sort their connection is', () => {
    const [from, to] = sorted(sorts, { sort: 'Same feeling' }).children;
    expect(from?.sorts).toEqual({ '0.1': 1 });
    expect(to?.sorts).toEqual({ '0.0': 1 });
    // The names read the same from both ends, so the link leads both ways.
    expect([from?.links, to?.links, to?.backlinks]).toEqual([['0.1'], ['0.0'], []]);
  });

  it('refuses two cards that name two sorts for the same connection', () => {
    const link = (to: string, sort: string) => ({ ...text, key: to === 'a' ? 'b' : 'a', links: [{ to, why: 'W', sort }] });
    const pair = (second: string) => loadContent({ ...text, linkSorts: sorts, children: [link('b', 'Same story'), link('a', second)] });
    expect(() => pair('Same feeling')).toThrow('link to each other with two different sorts');
    expect(() => pair('Same story')).not.toThrow();
  });

  it.each([
    [sorts, {}, {}, 'Card 0.0 ("A"): the link to "x" needs a sort, one of Same story, Same feeling'],
    [sorts, { sort: 'Other' }, {}, 'needs a sort, one of Same story, Same feeling'],
    [undefined, { sort: 'Same story' }, {}, 'has a sort, which needs linkSorts on the top card'],
    [sorts, { sort: 3 }, {}, 'sort must be text, not a number'],
    [['One'], { sort: 'One' }, {}, 'linkSorts must be a list of 2 to 3 names'],
    [['a', 'b', 'c', 'd'], { sort: 'a' }, {}, 'linkSorts must be a list of 2 to 3 names'],
    [['One', 'One'], { sort: 'One' }, {}, 'linkSorts has the same name twice'],
    [['One', 'A name that is too long'], { sort: 'One' }, {}, 'at most 14 characters'],
    [sorts, { sort: 'Same story' }, { linkSorts: sorts }, 'linkSorts only works on the top card'],
  ])('refuses %j with %j and %j', (linkSorts, link, card, message) => {
    expect(() => sorted(linkSorts, link, card)).toThrow(message);
  });
});
