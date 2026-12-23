import { describe, expect, it } from 'vitest';
import { wheelDelta } from './safari-pinch';

describe('wheelDelta', () => {
  it('is negative when the fingers spread, like Chrome', () => {
    expect(wheelDelta(1, 1.5)).toBeLessThan(0);
    expect(wheelDelta(1.5, 1)).toBeGreaterThan(0);
  });

  it('matches the size Chrome documents: scale = exp(-deltaY / 100)', () => {
    expect(Math.exp(-wheelDelta(1, 1.3) / 100)).toBeCloseTo(1.3);
  });

  it('adds up to the same zoom however many events a pinch is split into', () => {
    expect(wheelDelta(1, 1.2) + wheelDelta(1.2, 2)).toBeCloseTo(wheelDelta(1, 2));
  });

  it('cancels out when a pinch is reversed', () => {
    expect(wheelDelta(1, 2) + wheelDelta(2, 1)).toBeCloseTo(0);
  });
});
