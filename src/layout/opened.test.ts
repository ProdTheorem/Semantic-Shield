import { describe, expect, it } from 'vitest';
import { makeRoom, openedSize, type Item } from './opened';

const field = { x: -200, width: 1280, height: 700 };
const item = (id: string, x: number, y: number, width: number, height: number): Item => ({ id, box: { x, y, width, height } });
const moved = (items: Item[]) => {
  const room = makeRoom(items, field);
  return items.map(({ id, box }) => ({ id, ...box, x: box.x + (room.get(id)?.x ?? NaN), y: box.y + (room.get(id)?.y ?? NaN) }));
};

describe('making room for open cards', () => {
  it('leaves cards alone that are clear of each other', () => {
    expect([...makeRoom([item('a', 0, 100, 200, 40), item('b', 400, 300, 200, 40)], field).values()]).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  });

  it('moves the others and never the card someone points at', () => {
    const items = [item('open', 100, 200, 330, 180), item('b', 150, 230, 330, 90), item('c', 90, 330, 180, 38), item('d', 380, 180, 180, 38)];
    const after = moved(items);
    expect(after[0]).toMatchObject({ x: 100, y: 200 });
    after.forEach((a, index) => {
      for (const b of after.slice(index + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }
    });
  });

  it('brings an open card at the edge inside the window', () => {
    const [open] = moved([item('open', 1000, 650, 330, 180)]);
    expect((open?.x ?? 0) + 330).toBeLessThanOrEqual(1080);
    expect((open?.y ?? 0) + 180).toBeLessThanOrEqual(700);
  });
});

it('grows from resting, through half open, to open, without ever shrinking', () => {
  const size = { width: 330, half: 90, full: 190 };
  let before = openedSize({ width: 12, height: 12 }, size, 0);
  expect(before).toEqual({ width: 12, height: 12 });
  for (let open = 0.05; open <= 1.001; open += 0.05) {
    const now = openedSize({ width: 12, height: 12 }, size, open);
    expect(now.width).toBeGreaterThanOrEqual(before.width);
    expect(now.height).toBeGreaterThan(before.height);
    before = now;
  }
  expect(openedSize({ width: 12, height: 12 }, size, 0.5)).toEqual({ width: 330, height: 90 });
});

it('finds room in a crowd', () => {
  // Eight titles and four half-open cards around the open one, as in the topic about this engine.
  const items = [
    item('open', 180, 200, 330, 170),
    ...[0, 1, 2, 3].map((i) => item(`half${i}`, 60 + i * 150, 120 + i * 110, 330, 94)),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => item(`title${i}`, -100 + (i % 4) * 260, 150 + Math.floor(i / 4) * 250, 200, 38)),
  ];
  const after = moved(items);
  const covered = after.flatMap((a, index) =>
    after
      .slice(index + 1)
      .filter((b) => a.x + a.width > b.x && b.x + b.width > a.x && a.y + a.height > b.y && b.y + b.height > a.y)
      .map((b) => `${a.id} and ${b.id}`),
  );
  expect(covered).toEqual([]);
});
