import { beforeEach, expect, it } from 'vitest';
import type { Shape } from '../layout/layout';
import { Navigator } from './navigator';

const root: Shape = {
  id: '0',
  children: [
    { id: '0.0', children: [{ id: '0.0.0', children: [] }] },
    { id: '0.1', children: [{ id: '0.1.0', children: [] }] },
  ],
};
let nav: Navigator;
const second = (card: Shape): number => card.children.length - 1;

beforeEach(() => {
  nav = new Navigator(root);
});

it('zooms into the card under the pointer and settles on a clear level', () => {
  nav.zoomBy(0.6, second);
  expect(nav.target(1)).toBeGreaterThan(0.5);
  nav.settle();
  expect(nav.target(1)).toBe(1);
  expect(nav.current().id).toBe('0.1');
});

it('falls back if you let go early', () => {
  nav.zoomBy(0.3, second);
  nav.settle();
  expect(nav.target(1)).toBe(0);
});

it('stops at the deepest card and at the whole topic', () => {
  for (let i = 0; i < 30; i++) nav.zoomBy(0.2, second);
  expect(nav.target(1)).toBe(2);
  expect(nav.current().id).toBe('0.1.0');
  for (let i = 0; i < 30; i++) nav.zoomBy(-0.2, second);
  expect(nav.target(1)).toBe(0);
});

it('comes back to the same view after zooming in and out', () => {
  nav.focusChild(1);
  nav.zoomBy(1, () => 0);
  nav.zoomBy(-1, () => 0);
  expect(nav.target(1)).toBe(0);
  expect(nav.focusOf('0')).toBe(1);
});

it('moves with the arrow keys and stops at the ends', () => {
  nav.moveFocus(1);
  expect(nav.focusOf('0')).toBe(0);
  nav.moveFocus(1);
  nav.moveFocus(1);
  expect(nav.focusOf('0')).toBe(1);
});

it.each([
  [0.05, 1, 1],
  [1.3, 1, 2],
  [1, 1, 1],
  [1.95, -1, 1],
  [1, -1, 1],
])('at %d, scrolling in direction %d settles on level %d', (at, direction, level) => {
  nav.zoomBy(at, second);
  nav.settle(direction);
  expect(nav.target(1)).toBe(level);
});

it('forgets what had the focus further in, but not where you are', () => {
  nav.focusChild(1);
  nav.zoomBy(1, () => 0);
  nav.focusChild(0);
  nav.zoomBy(-1, () => 0);
  nav.forgetDeeper();
  expect(nav.focusOf('0')).toBe(1);
  expect(nav.focusOf('0.1')).toBeUndefined();
});

it.each([0, 0.3, 0.77, 1, 1.5, 2])('holds at the zoom on screen, %d, whatever the pull', (zoom) => {
  nav.zoomBy(2, second);
  for (const pull of [0, 0.7, 1]) {
    nav.holdAt(zoom, pull);
    expect(nav.target(pull)).toBeCloseTo(zoom, 4);
  }
});

it('can keep the way to one more card, but not what was open inside it', () => {
  nav.goTo({ id: '0.1.0', level: 1 });
  nav.goTo({ id: '0.0', level: 0 });
  nav.forgetDeeper('0.1.0');
  expect(nav.focusOf('0.1')).toBe(0);
  nav.forgetDeeper('0.1');
  expect(nav.focusOf('0.1')).toBeUndefined();
});
