import { describe, expect, it } from 'vitest';
import { detailFor, factsFit, heightForAll, switchHeights, type Detail } from './detail';
import { computeLayout, heightForInner, NO_EXTRA, shareHeight, type Shape } from './layout';

const leaf = (id: string): Shape => ({ id, children: [] });
const root: Shape = {
  id: '0',
  children: [0, 1, 2, 3, 4].map((i) => ({
    id: `0.${i}`,
    children: [0, 1, 2].map((j) => leaf(`0.${i}.${j}`)),
  })),
};
const attention = (id: string): number[] => (id === '0' ? [0, 1, 0, 0, 0] : [0, 0, 1]);
const layoutAt = (zoom: number) =>
  computeLayout({ root, width: 720, height: 800, zoom, attention, openness: 0.7 });

describe('shareHeight', () => {
  it.each([0, 0.3, 0.77, 1])('always hands out exactly the space there is (takeover %d)', (takeover) => {
    for (const total of [20, 150, 800]) {
      const heights = shareHeight(total, [0.1, 0.6, 0.3], 0.7, takeover);
      expect(heights.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 6);
    }
  });
});

describe('computeLayout', () => {
  it('fills the whole view with the focused card at each full level', () => {
    const full = { x: 0, y: 0, width: 720, height: 800 };
    expect(layoutAt(0).get('0')).toMatchObject(full);
    expect(layoutAt(1).get('0.1')).toMatchObject(full);
    expect(layoutAt(2).get('0.1.2')).toMatchObject(full);
  });

  it('never makes a card jump while zooming steadily', () => {
    const steps = 2000;
    let previous = layoutAt(0);
    for (let i = 1; i <= steps; i++) {
      const next = layoutAt((2 * i) / steps);
      for (const [id, box] of next) {
        const old = previous.get(id);
        expect(Math.abs(box.y - (old?.y ?? NaN))).toBeLessThan(3);
        expect(Math.abs(box.height - (old?.height ?? NaN))).toBeLessThan(3);
      }
      previous = next;
    }
  });

  it('keeps every card inside its parent', () => {
    for (let zoom = 0; zoom <= 2; zoom += 0.05) {
      const boxes = layoutAt(zoom);
      for (const [id, box] of boxes) {
        const parent = boxes.get(id.split('.').slice(0, -1).join('.'));
        if (!parent) continue;
        expect(box.y).toBeGreaterThanOrEqual(parent.y - 0.001);
        expect(box.y + box.height).toBeLessThanOrEqual(parent.y + parent.height + 0.001);
      }
    }
  });
});

describe('detailFor', () => {
  it('shows more as a card grows and less as it shrinks', () => {
    const seen: Detail[] = [];
    let level: Detail = 0;
    for (const height of [40, 80, 150, 300, 150, 80, 40]) seen.push((level = detailFor(height, level)));
    expect(seen).toEqual([0, 1, 2, 3, 2, 1, 0]);
  });

  it('does not flicker when the height trembles on a threshold', () => {
    let level: Detail = detailFor(72, 0);
    for (const height of [71, 72, 64, 73, 62]) {
      level = detailFor(height, level);
      expect(level).toBe(1);
    }
  });

  it('shows inner cards only when all their titles fit', () => {
    expect(detailFor(300, 0, 3)).toBe(3);
    expect(detailFor(300, 0, 5)).toBe(2);
    expect(detailFor(360, 0, 5)).toBe(3);
  });

  it.each([0, 3, 5])('switches exactly at the heights it reports (%d inner cards)', (inner) => {
    for (const level of [1, 2, 3] as const) {
      const { gains, loses } = switchHeights(level, inner);
      const below = (level - 1) as Detail;
      expect(detailFor(gains, below, inner)).toBe(level);
      expect(detailFor(gains - 0.1, below, inner)).toBe(below);
      expect(detailFor(loses, level, inner)).toBe(level);
      expect(detailFor(loses - 0.1, level, inner)).toBeLessThan(level);
    }
  });

  it('drops text as soon as it no longer fits', () => {
    expect(detailFor(61, 1)).toBe(0);
    expect(detailFor(135, 2)).toBe(1);
  });
});

describe('longer text, in a narrow window', () => {
  const extra = { title: 26, summary: 50, text: 150, facts: 40 };

  it('changes nothing when no card needs more room', () => {
    const options = { root, width: 720, height: 800, zoom: 0.4, attention, openness: 0.7 };
    expect(computeLayout({ ...options, extra: () => NO_EXTRA })).toEqual(computeLayout(options));
  });

  it('gives inner cards their full titles at the height where they appear', () => {
    const height = heightForInner(5, extra);
    const even = () => [0.2, 0.2, 0.2, 0.2, 0.2];
    const boxes = computeLayout({ root, width: 300, height, zoom: 0, attention: even, openness: 0.7, extra: () => extra });
    expect(boxes.get('0.0')?.height).toBeCloseTo(32 + extra.title, 6);
    expect(boxes.get('0.0')?.y).toBe(140 + extra.text);
    expect(detailFor(switchHeights(3, 5, extra).gains, 0, 5, extra)).toBe(3);
  });

  it('shows everything at the height it asks for', () => {
    expect(detailFor(heightForAll(0, 0, extra), 0, 0, extra)).toBe(3);
    expect(factsFit(heightForAll(0, 4, extra), 4, false, extra)).toBe(true);
    expect(factsFit(heightForAll(0, 4, extra) - 1, 4, false, extra)).toBe(false);
  });
});
