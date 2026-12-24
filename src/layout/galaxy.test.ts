import { describe, expect, it } from 'vitest';
import { anchorForDrag, anchorForZoom, computeGalaxy, type GalaxyInput, type Point } from './galaxy';
import { computeLayout, type Shape } from './layout';
import { placeCards } from './places';

const card = (id: string, inner = 0): Shape => ({
  id,
  children: Array.from({ length: inner }, (_, index) => card(`${id}.${index}`)),
});
const root: Shape = { id: '0', children: [card('0.0', 3), card('0.1', 2), card('0.2'), card('0.3', 4)] };
const places = placeCards(root, [['0.0', '0.1'], ['0.1.0', '0.3.2']], () => 180);

const input = (zoom: number, focus: number | undefined, anchor: Point = { x: 0, y: 0 }): GalaxyInput => ({
  root,
  places,
  anchor,
  zoom,
  width: 752,
  height: 700,
  field: { x: -264, width: 1280 },
  openness: 0.5,
  attention: (id) => {
    const count = id === '0' ? 4 : id === '0.0' ? 3 : id === '0.1' ? 2 : id === '0.3' ? 4 : 0;
    return Array.from({ length: count }, (_, index) => (id !== '0' || focus === undefined ? 1 / count : Number(index === focus)));
  },
});
const middle = (at: GalaxyInput, id: string): Point => {
  const box = computeGalaxy(at).get(id);
  if (!box) throw new Error(`No box for ${id}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

describe('the galaxy', () => {
  it('shows every card inside the window from far away', () => {
    for (const [id, box] of computeGalaxy(input(0, undefined))) {
      if (id === '0') continue;
      expect(box.x, id).toBeGreaterThanOrEqual(-264);
      expect(box.x + box.width, id).toBeLessThanOrEqual(1016);
      expect(box.y, id).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, id).toBeLessThanOrEqual(700);
    }
  });

  it('is exactly the list once a card fills the stage, at that level and deeper', () => {
    for (const zoom of [1, 1.4, 2]) {
      const list = computeLayout(input(zoom, 0));
      const galaxy = computeGalaxy(input(zoom, 0));
      for (const id of ['0.0', '0.0.0', '0.0.1', '0.0.2']) {
        const [a, b] = [list.get(id), galaxy.get(id)];
        for (const side of ['x', 'y', 'width', 'height'] as const) expect(b?.[side], `${id} ${side}`).toBeCloseTo(a?.[side] ?? NaN, 6);
      }
      expect(galaxy.get('0.1')?.strength).toBeCloseTo(0);
    }
  });

  it('never jumps on the way in', () => {
    const steps = 400;
    let before = computeGalaxy(input(0, 3));
    for (let i = 1; i <= steps; i++) {
      const now = computeGalaxy(input(i / steps, 3));
      for (const id of ['0.3', '0.3.0', '0.3.3']) {
        for (const side of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs((now.get(id)?.[side] ?? NaN) - (before.get(id)?.[side] ?? NaN)), `${id} ${side} at ${i / steps}`).toBeLessThan(12);
        }
      }
      before = now;
    }
  });

  it('keeps what is under the pointer still while zooming, also after the pointer has moved', () => {
    // Below the zoom where a card starts to grow, so that only the camera moves.
    const start = input(0.05, undefined);
    const spot = middle(start, '0.2');
    const pointer = { x: spot.x + 264 - 640, y: spot.y - 350 };
    const anchor = anchorForZoom(start, pointer, 0.05, 0.28);
    const after = middle(input(0.28, undefined, anchor), '0.2');
    expect(after.x).toBeCloseTo(spot.x, 4);
    expect(after.y).toBeCloseTo(spot.y, 4);
  });

  it('moves with the hand when dragged, and stops at the edge of the overview', () => {
    const start = input(0.25, undefined);
    const before = middle(start, '0.1');
    const after = middle({ ...start, anchor: anchorForDrag(start, { x: 30, y: -20 }, 0.25) }, '0.1');
    expect(after.x - before.x).toBeCloseTo(30, 4);
    expect(after.y - before.y).toBeCloseTo(-20, 4);
    expect(anchorForDrag(start, { x: -1e6, y: 1e6 }, 0.25)).toEqual({ x: 640, y: -350 });
  });

  it('always ends in the whole galaxy, wherever you were', () => {
    const near = computeGalaxy(input(0, undefined, { x: 0, y: 0 }));
    const far = computeGalaxy(input(0, undefined, { x: 500, y: -300 }));
    expect(far).toEqual(near);
  });
});
