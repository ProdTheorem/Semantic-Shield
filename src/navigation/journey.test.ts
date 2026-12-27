import { beforeEach, expect, it } from 'vitest';
import type { Shape } from '../layout/layout';
import { Journey } from './journey';
import { Navigator } from './navigator';

const leaf = (id: string): Shape => ({ id, children: [] });
const root: Shape = {
  id: '0',
  children: [0, 1].map((i) => ({ id: `0.${i}`, children: [leaf(`0.${i}.0`), leaf(`0.${i}.1`)] })),
};
let nav: Navigator;
let journey: Journey;

/** Lets the cards arrive at every stage, and lists the level and card in focus at each. */
const finish = (): string[] => {
  const seen = [];
  while (journey.current) {
    seen.push(`${nav.place().level} ${nav.place().id}`);
    journey.advance(0);
  }
  return seen;
};

beforeEach(() => {
  nav = new Navigator(root);
  journey = new Journey(nav);
  nav.goTo({ id: '0.0.1', level: 1 });
});

it('goes out until both ends share a view, across, then in', () => {
  journey.follow('0.1.0');
  expect(finish()).toEqual(['0 0.0', '0 0.1', '1 0.1.0']);
});

it('stays on the same level for a card in the same list', () => {
  journey.follow('0.0.0');
  expect(new Set(finish().map((stage) => stage[0]))).toEqual(new Set(['1']));
  expect(nav.place()).toEqual({ id: '0.0.0', level: 1 });
});

it.each(['0', '0.0', '0.1'])('can reach card %s, further out', (id) => {
  journey.follow(id);
  finish();
  expect(nav.place()).toEqual({ id, level: 0 });
});

it('waits until the cards are close before the next stage', () => {
  journey.follow('0.1.0');
  expect(journey.advance(0.5)).toBe(false);
  expect(nav.place().id).toBe('0.0');
});

it('goes straight there with reduced motion', () => {
  journey.follow('0.1.0', true);
  expect(finish()).toEqual(['1 0.1.0']);
});

it('returns to each card it came from, then has nowhere to return to', () => {
  journey.follow('0.1.0');
  finish();
  journey.follow('0.0.0');
  finish();
  expect(journey.back()).toBe(true);
  finish();
  expect(nav.place()).toEqual({ id: '0.1.0', level: 1 });
  expect(journey.back()).toBe(true);
  finish();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 1 });
  expect(journey.back()).toBe(false);
});

it('returns to a card that filled the view', () => {
  nav.goTo({ id: '0.0.1', level: 2 });
  journey.follow('0.1.0');
  finish();
  journey.back();
  finish();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 2 });
});

it('turns back at once while zooming out', () => {
  journey.follow('0.1.0');
  journey.back();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 1 });
});

it('turns back at once while crossing', () => {
  journey.follow('0.1.0');
  journey.advance(0);
  expect(nav.place().id).toBe('0.1');
  journey.back();
  expect(nav.place()).toEqual({ id: '0.0', level: 0 });
  finish();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 1 });
});

it('comes back up first when you have gone deeper', () => {
  journey.follow('0.1.0');
  finish();
  nav.zoomBy(1, () => 0);
  journey.interrupt();
  expect(journey.back()).toBe(false);
  nav.zoomBy(-1, () => 0);
  journey.interrupt();
  expect(journey.returnsTo).toBe('0.0.1');
});

it('forgets the way back once you leave the place you arrived at', () => {
  journey.follow('0.1.0');
  finish();
  nav.zoomBy(-1, () => 0);
  journey.interrupt();
  nav.zoomBy(1, () => 0);
  expect(journey.back()).toBe(false);
});

it('stops when interrupted', () => {
  journey.follow('0.1.0');
  journey.interrupt();
  expect(journey.current).toBeUndefined();
  expect(journey.advance(0)).toBe(false);
});

it('keeps the way back when stopped on the way', () => {
  journey.follow('0.1.0');
  journey.stop();
  expect(journey.current).toBeUndefined();
  expect(journey.back()).toBe(true);
  finish();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 1 });
});

it('has nothing to return to when broken off before leaving', () => {
  journey.follow('0.1.0');
  nav.holdAt(0.9, 0);
  journey.interrupt();
  expect(nav.place()).toEqual({ id: '0.0.1', level: 1 });
  expect(journey.returnsTo).toBeUndefined();
});

it('knows whether it is on the way there or back', () => {
  expect(journey.returning).toBe(false);
  journey.follow('0.1.0');
  expect(journey.returning).toBe(false);
  journey.back();
  expect(journey.returning).toBe(true);
  finish();
  expect(journey.returning).toBe(false);
});

const [from, to] = [{ id: '0.0.1', level: 1 }, { id: '0.1.0', level: 1 }];

it('visits a place in the history the same way, without adding a way back', () => {
  journey.visit(to, undefined);
  expect(finish()).toEqual(['0 0.0', '0 0.1', '1 0.1.0']);
  expect(journey.returnsTo).toBeUndefined();
});

it('forgets the link when the history goes back over it, and knows it again going forward', () => {
  journey.follow(to.id);
  finish();
  journey.visit(from, undefined);
  finish();
  expect(journey.returnsTo).toBeUndefined();
  journey.visit(to, from);
  finish();
  expect(journey.wayBack).toEqual(from);
  journey.back();
  finish();
  expect(nav.place()).toEqual(from);
});

it('knows the way back again after leaving the place a link led to', () => {
  journey.follow(to.id);
  finish();
  nav.zoomBy(-1, () => 0);
  journey.interrupt();
  journey.visit(to, from);
  finish();
  expect(journey.wayBack).toEqual(from);
});

it('has no way back where the history says there was none', () => {
  journey.follow(to.id);
  finish();
  journey.visit({ id: '0.0.0', level: 1 }, undefined);
  finish();
  expect(journey.returnsTo).toBeUndefined();
});

it('still returns to the right card when an Escape is broken off before leaving', () => {
  journey.follow('0.1.0');
  finish();
  journey.follow('0.0.0');
  finish();
  journey.back();
  nav.holdAt(0.9, 0);
  journey.interrupt();
  expect(nav.place()).toEqual({ id: '0.0.0', level: 1 });
  expect(journey.returnsTo).toBe('0.1.0');
});

it('does not take a visit from the history for a link when it is broken off', () => {
  journey.visit(to, undefined);
  while (nav.place().id !== to.id || nav.place().level !== to.level) journey.advance(0);
  journey.interrupt();
  expect(nav.place()).toEqual(to);
  expect(journey.returnsTo).toBeUndefined();
});

it('still returns to the right card when going back in the history is broken off before leaving', () => {
  journey.follow(to.id);
  finish();
  journey.visit(from, undefined);
  nav.holdAt(0.9, 0);
  journey.interrupt();
  expect(nav.place()).toEqual(to);
  expect(journey.returnsTo).toBe(from.id);
});
