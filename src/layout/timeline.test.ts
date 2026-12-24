import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content/content';
import type { Direction } from './nearby';
import { alongLines, placeOnTimeline, timeInWords, type TimedShape } from './timeline';

const field = { width: 1280, height: 700 };
const load = (name: string): TimedShape => loadContent(JSON.parse(readFileSync(`content/${name}.json`, 'utf8')));
const topics = ['swedish-pancakes', 'one-second', 'the-general'];
const place = (name: string, size = field) => placeOnTimeline(load(name), () => 190, size);
const card = (id: string, time?: [number, number], children: TimedShape[] = []): TimedShape => ({ id, children, ...(time ? { time } : {}) });
const spot = (places: ReturnType<typeof place>, id: string) => {
  const found = places.spots.get(id);
  if (!found) throw new Error(`No ${id}`);
  return { ...found, left: found.x - found.width / 2, right: found.x + found.width / 2 };
};

describe('placing cards by their time', () => {
  it('makes a card as wide as it lasts, and starts it where the last one ends', () => {
    const places = place('swedish-pancakes');
    const [rest, fry] = [spot(places, '0.2'), spot(places, '0.3')];
    expect(fry.width / rest.width).toBeCloseTo(2);
    expect(fry.left).toBeCloseTo(rest.right);
    expect(fry.right).toBeCloseTo(places.bounds.width);
  });

  it('gives a card too short for its title a mark of its true length, with the title beside it', () => {
    const places = place('swedish-pancakes');
    const mark = places.axis.marks.find(({ id }) => id === '0.1');
    expect(mark?.width).toBeCloseTo((places.bounds.width * 5) / 35);
    expect(spot(places, '0.1').left).toBeGreaterThan((mark?.x ?? 0) + (mark?.width ?? 0));
    // Serving is at the very end, so there the title comes before its mark.
    expect(spot(places, '0.4').right).toBeLessThan(places.bounds.width);
  });

  it.each([320, 390, 700, 1280])('never hides a mark behind a card in a window of %i px', (width) => {
    for (const name of topics) {
      const { axis, ...places } = place(name, { width, height: 800 });
      for (const mark of axis.marks) {
        const { left, right, y, height } = spot({ axis, ...places }, mark.id);
        const beside = mark.x + mark.width <= left || mark.x >= right;
        expect(beside || mark.y < y - height / 2, `${name} ${mark.id}`).toBe(true);
      }
    }
  });

  it('gives each tenfold the same step for durations, and says so', () => {
    const { axis } = place('one-second');
    expect(axis.ticks.map(({ label }) => label)).toEqual(['10 ns', '100 ns', '1 µs', '10 µs', '100 µs', '1 ms', '10 ms', '100 ms', '1 s']);
    const steps = axis.ticks.slice(1).map(({ x }, i) => x - (axis.ticks[i]?.x ?? 0));
    for (const step of steps) expect(step).toBeCloseTo(steps[0] ?? 0);
    expect(axis.note).toContain('10 times');
  });

  it('says how much longer each step really is when there is no room for all of them', () => {
    const { axis } = place('one-second', { width: 375, height: 800 });
    const factor = Number(/(\d+) times/.exec(axis.note)?.[1]);
    expect(axis.ticks.map(({ label }) => label).slice(0, 2)).toEqual(['10 ns', '10 µs']);
    expect(factor).toBe(1000);
  });

  it('goes down through every row, and says when a card is', () => {
    const { spots } = place('swedish-pancakes');
    const rows: string[] = [];
    for (let id: string | undefined = '0.1'; id; id = alongLines(spots, id, 'down')) if (id.split('.').length === 2) rows.push(id);
    expect(rows).toEqual(['0.1', '0.2', '0.3', '0.4', '0.0']);
    expect(timeInWords('minutes', [15, 35])).toBe('From minute 15 to 35');
    expect(timeInWords('years', [1926.5, 1926.5])).toBe('In 1926');
    expect(timeInWords('durations', [1, 1])).toBe('');
  });

  it('keeps cards without a time off the axis', () => {
    const places = place('the-general');
    const lowest = Math.max(...['0.0', '0.2', '0.4'].map((id) => spot(places, id).y));
    for (const id of ['0.1', '0.3']) {
      expect(spot(places, id).y).toBeGreaterThan(places.axis.untimed ?? Infinity);
      expect(spot(places, id).y).toBeGreaterThan(lowest);
    }
    expect(place('one-second').axis.untimed).toBeUndefined();
  });

  it.each(topics.flatMap((name) => [[name, 1280, 700], [name, 1280, 430], [name, 390, 800]] as const))(
    'keeps everything in %s apart and inside at %i x %i px',
    (name, width, height) => {
      const places = place(name, { width, height });
      const all = [...places.spots.keys()].map((id) => ({ id, ...spot(places, id) }));
      for (const one of all) {
        expect(one.left).toBeGreaterThanOrEqual(-0.01);
        expect(one.right).toBeLessThanOrEqual(places.bounds.width + 0.01);
        expect(one.y + one.height / 2).toBeLessThanOrEqual(places.bounds.height);
        for (const other of all) {
          if (one.id >= other.id) continue;
          const apart = Math.abs(one.x - other.x) >= (one.width + other.width) / 2 || Math.abs(one.y - other.y) >= (one.height + other.height) / 2;
          expect(apart, `${one.id} and ${other.id}`).toBe(true);
        }
      }
    },
  );

  it.each(topics)('leads to every card in %s with the arrow keys', (name) => {
    const { spots } = place(name);
    const seen = new Set(['0.0']);
    for (const id of seen) {
      for (const way of ['up', 'down', 'left', 'right'] as Direction[]) {
        const next = alongLines(spots, id, way);
        if (next) seen.add(next);
      }
    }
    expect([...spots.keys()].filter((id) => !seen.has(id))).toEqual([]);
  });

  it('copes with many cards, one time for all, and long inner lists', () => {
    const many = Array.from({ length: 40 }, (_, i) => card(`0.${i}`, [i, i + 1], Array.from({ length: 40 }, (_, j) => card(`0.${i}.${j}`))));
    const same = [card('0.0', [5, 5]), card('0.1', [5, 5])];
    for (const [timeline, children] of [['minutes', many], ['years', same], ['durations', same]] as const) {
      const { spots, bounds, axis } = placeOnTimeline({ id: '0', timeline, children }, () => 190, field);
      for (const { x, y } of spots.values()) expect(Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= bounds.width).toBe(true);
      expect(axis.ticks.length).toBeGreaterThan(0);
      expect(axis.ticks.length).toBeLessThan(20);
    }
  });
});
