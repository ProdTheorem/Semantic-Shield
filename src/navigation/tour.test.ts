import { describe, expect, it } from 'vitest';
import { loadContent, type Card } from '../content/content';
import { loadTopics } from '../content/topics';
import { planTour, type TourStep } from './tour';

const card = (title: string, more: object = {}): object => ({ title, summary: 'What.', detail: 'Why.', ...more });
const measures = [
  { name: 'a', value: 0.2, label: '1' },
  { name: 'b', value: 0.4, label: '2' },
];
const plan = (...children: object[]): TourStep[] => planTour(loadContent(card('Topic', { children })));
const places = (steps: TourStep[]) => steps.map(({ place, follow }) => `${place.level} ${place.id}${follow ? ' link' : ''}`);

it('goes into a card, to an inner card, along a link and back out', () => {
  const steps = plan(
    card('A', { children: [card('A0'), card('A1', { links: ['far'] })] }),
    card('B', { children: [card('B0', { key: 'far' })] }),
  );
  expect(places(steps)).toEqual(['0 0', '1 0.0', '2 0.0.1', '2 0.0.1', '1 0.1.0 link', '0 0']);
  expect(steps[3]?.caption).toBe('This card links to another: B0');
});

it('leaves out the link in a topic without links, and goes to the card with the most to show', () => {
  const steps = plan(card('A', { children: [card('A0')] }), card('B', { children: [card('B0', { measures })] }));
  expect(places(steps)).toEqual(['0 0', '1 0.1', '2 0.1.0', '0 0']);
  expect(steps.map(({ caption }) => caption).join()).not.toMatch(/link/);
});

it('prefers a link to a card elsewhere, from a card with measures', () => {
  const steps = plan(
    card('A', { children: [card('A0', { links: ['near'] }), card('A1', { key: 'near' })] }),
    card('B', { children: [card('B0', { links: ['near'] }), card('B1', { links: ['near'], measures })] }),
  );
  expect(places(steps)).toContain('2 0.1.1');
});

it('looks inside a card it arrives at in the overview', () => {
  const steps = plan(
    card('A', { children: [card('A0', { links: ['b'] })] }),
    card('B', { key: 'b', children: [card('B0')] }),
  );
  expect(places(steps).slice(-3)).toEqual(['0 0.1 link', '1 0.1', '0 0']);
});

it('does not call a card around or inside another one elsewhere', () => {
  const steps = plan(card('A', { key: 'a', children: [card('A0', { links: ['a'] })] }));
  expect(places(steps).join()).not.toMatch(/link/);
});

it('works with one level of cards, and has nothing to show without any', () => {
  expect(places(plan(card('A'), card('B')))).toEqual(['0 0', '1 0.0', '0 0']);
  expect(plan()).toEqual([]);
});

describe('every topic in content/', () => {
  const files = import.meta.glob<string>('../../content/*.json', { eager: true, query: '?raw', import: 'default' });
  const topics = [...loadTopics(files).topics];
  it.each(topics)('%s gets a tour of about 20 seconds that ends where it began', (_, root: Card) => {
    const steps = planTour(root);
    const seconds = steps.reduce((sum, { lasts }) => sum + lasts, 0) / 1000;
    expect(seconds).toBeGreaterThan(17);
    expect(seconds).toBeLessThan(23);
    expect(steps.at(-1)?.place).toEqual({ id: '0', level: 0 });
    expect(steps.some(({ follow }) => follow)).toBe(true);
    // Otherwise a screen reader would not hear the second one.
    steps.slice(1).forEach(({ caption }, i) => expect(caption).not.toBe(steps[i]?.caption));
  });
});
