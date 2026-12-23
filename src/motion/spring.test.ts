import { expect, it } from 'vitest';
import { spring, step } from './spring';

const run = (s: ReturnType<typeof spring>, frames: number, dt: number): void => {
  for (let i = 0; i < frames; i++) step(s, 14, dt);
};

it('arrives without passing the target', () => {
  const s = { ...spring(0), target: 1 };
  let highest = 0;
  for (let i = 0; i < 200; i++) {
    step(s, 14, 1 / 60);
    highest = Math.max(highest, s.value);
  }
  expect(s.value).toBe(1);
  expect(highest).toBeLessThanOrEqual(1);
});

it('follows the same path at 60 and 120 frames per second', () => {
  const slow = { ...spring(0), target: 1 };
  const fast = { ...spring(0), target: 1 };
  run(slow, 10, 1 / 60);
  run(fast, 20, 1 / 120);
  expect(fast.value).toBeCloseTo(slow.value, 10);
});

it('keeps its place and speed when the direction is reversed', () => {
  const s = { ...spring(0), target: 1 };
  run(s, 8, 1 / 60);
  const before = { ...s };
  s.target = 0;
  step(s, 14, 0.0001);
  expect(s.value).toBeCloseTo(before.value, 2);
  expect(s.velocity).toBeCloseTo(before.velocity, 1);
});
