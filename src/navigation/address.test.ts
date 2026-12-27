import { describe, expect, it } from 'vitest';
import { loadTopics } from '../content/topics';
import { Addresses, insideOf, nextStep, pageTitle, slug, type Named } from './address';
import type { Place } from './navigator';

type Raw = [title: string, children?: Raw[], key?: string];
const card = ([title, children = [], key]: Raw, id = '0'): Named => ({
  id,
  title,
  ...(key === undefined ? {} : { key }),
  children: children.map((child, index) => card(child, `${id}.${index}`)),
});
const topic = (...children: Raw[]) => new Addresses(card(['Topic', children]));
const inside = (id: string): Place => ({ id, level: id.split('.').length - 1 });
const focus = (id: string): Place => ({ id, level: id.split('.').length - 2 });

describe('names', () => {
  it.each([
    ['The burning bridge', 'the-burning-bridge'],
    ['Crème brûlée, à la carte!', 'creme-brulee-a-la-carte'],
    ['Ångström & Smörgås', 'angstrom-smorgas'],
    ['src/view/stage.ts', 'src-view-stage-ts'],
    ['loadContent()', 'loadcontent'],
    ["Keaton's  50% / 0.8 s", 'keatons-50-0-8-s'],
    ['東京 ガイド', '東京-ガイド'],
    ['?!', 'card'],
  ])('%s becomes %s', (text, name) => expect(slug(text)).toBe(name));

  it('uses the key when there is one, and still finds the title', () => {
    const film = topic(['Four key scenes', [['The chase'], ['The burning bridge', [], 'bridge']]]);
    expect(film.write(inside('0.0.1'))).toBe('four-key-scenes/bridge');
    expect(film.read('four-key-scenes/the-burning-bridge')).toEqual(inside('0.0.1'));
  });

  it('tells cards with the same name apart', () => {
    const same = topic(['Stir'], ['Stir'], ['Stir 2'], ['Stir', [], 'last'], ['?'], ['!']);
    const names = ['0.0', '0.1', '0.2', '0.3', '0.4', '0.5'].map((id) => same.write(inside(id)));
    expect(names).toEqual(['stir', 'stir-3', 'stir-2', 'last', 'card', 'card-2']);
  });

  it('tells being in a card from having it in focus', () => {
    const tea = topic(['Water', [['Boil']]]);
    expect([focus('0.0'), inside('0.0'), focus('0.0.0'), inside('0.0.0')].map((at) => tea.write(at))).toEqual([
      '~water', 'water', 'water/~boil', 'water/boil',
    ]);
    expect(tea.write(inside('0'))).toBe('');
  });
});

describe('finding a place', () => {
  const before: Raw[] = [['Water', [['Boil'], ['Pour', [], 'pour']]], ['Leaves', [['Steep']]]];
  const old = topic(...before);
  const at = (address: string, ...now: Raw[]) => topic(...now).read(address);

  it('survives reordering', () => {
    expect(at(old.write(inside('0.0.0')), ['Leaves'], ['Water', [['Pour'], ['Boil']]])).toEqual(inside('0.1.1'));
  });
  it('survives a new title around the card', () => {
    expect(at('water/~boil', ['Hot water', [['Boil']]])).toEqual(focus('0.0.0'));
  });
  it('finds a card with a key wherever it moved', () => {
    expect(at('water/pour', ['Water'], ['Cup', [['Fill', [], 'pour']]])).toEqual(inside('0.1.0'));
  });
  it('does not guess between two cards with the same name', () => {
    expect(at('water/boil', ['Kettle', [['Boil']]], ['Pan', [['Boil']]])).toEqual(inside('0'));
  });
  it.each([
    ['water/gone', inside('0.0')],
    ['water/~gone', inside('0.0')],
    ['gone', inside('0')],
    ['', inside('0')],
    ['~', inside('0')],
    ['//WATER//Boil/', inside('0.0.0')],
    ['water/%E0%A4%A', inside('0.0')],
    ['0.0.1', inside('0')],
  ])('%s goes to the closest card that exists', (address, place) => expect(old.read(address)).toEqual(place));
});

it('every place in every topic leads back to itself', () => {
  const files = import.meta.glob<string>('../../content/*.json', { eager: true, query: '?raw', import: 'default' });
  const { topics } = loadTopics(files);
  expect(topics.size).toBeGreaterThan(0);
  for (const root of topics.values()) {
    const addresses = new Addresses(root);
    const visit = (from: Named): void => {
      const places = from.id === '0' ? [inside('0')] : [inside(from.id), focus(from.id)];
      for (const place of places) {
        const text = addresses.write(place);
        expect(addresses.read(text), text).toEqual(place);
        expect(addresses.read(encodeURI(text)), text).toEqual(place);
      }
      from.children.forEach(visit);
    };
    visit(root);
  }
});

describe('history', () => {
  const step = (shown: Place, now: Place, more: { previous?: Place; pick?: boolean; link?: boolean } = {}) =>
    nextStep({
      shown,
      now,
      previous: more.previous,
      chosen: more.pick || more.link ? { id: now.id, byLink: Boolean(more.link) } : undefined,
    });

  it('ignores pointing at a card', () => {
    expect(step(inside('0.0'), focus('0.0.1')).kind).toBe('stay');
    expect(step(focus('0.0.0'), focus('0.0.1')).kind).toBe('stay');
  });
  it('replaces the entry for the arrow keys', () => {
    expect(step(inside('0.0'), focus('0.0.1'), { pick: true })).toEqual({ kind: 'replace', at: focus('0.0.1') });
    expect(step(focus('0.0.1'), focus('0.0.1'), { pick: true }).kind).toBe('stay');
  });
  it('adds an entry on the way in, and notes the card you left through', () => {
    expect(step(inside('0'), inside('0.1.0'))).toEqual({ kind: 'push', at: inside('0.1.0'), leaving: focus('0.1') });
    expect(step(focus('0.0'), inside('0.1'))).toMatchObject({ leaving: focus('0.1') });
  });
  it('does not name a card inside that is only pointed at', () => {
    expect(step(inside('0'), focus('0.1.0'))).toMatchObject({ kind: 'push', at: inside('0.1') });
  });
  it('adds an entry on the way out of an opened address, with the card you came out of', () => {
    expect(step(inside('0.1.0'), focus('0.1.0'))).toEqual({
      kind: 'push', at: focus('0.1.0'), leaving: inside('0.1.0'),
    });
  });
  it('goes back when you leave the way you came', () => {
    expect(step(inside('0.1'), focus('0.1'), { previous: focus('0.1') }).kind).toBe('back');
    expect(step(inside('0.1'), focus('0.0'), { previous: focus('0.1') })).toEqual({ kind: 'back', at: inside('0') });
  });
  it('adds an entry for a link, also in the same list', () => {
    expect(step(focus('0.0'), focus('0.1'), { link: true }).kind).toBe('push');
    expect(step(focus('0.0'), focus('0.1.2'), { link: true })).toMatchObject({ kind: 'push', leaving: focus('0.0') });
  });
  it('goes back when a link is returned from, but only to the very card', () => {
    const at = focus('0.1.2');
    expect(step(at, focus('0.0'), { link: true, previous: focus('0.0') }).kind).toBe('back');
    expect(step(at, focus('0.0'), { link: true, previous: focus('0.2') }).kind).toBe('push');
  });
  it('knows which card you are in', () => {
    expect([inside('0.1.2'), focus('0.1.2'), focus('0.1')].map(insideOf)).toEqual(['0.1.2', '0.1', '0']);
  });
});

it('names the page after the card and the topic', () => {
  expect(pageTitle('Butter', 'Swedish pancakes', 'App')).toBe('Butter · Swedish pancakes');
  expect(pageTitle('Swedish pancakes', 'Swedish pancakes', 'App')).toBe('Swedish pancakes · App');
  expect(pageTitle('App', 'App', 'App')).toBe('App');
});
