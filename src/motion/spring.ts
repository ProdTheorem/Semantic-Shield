/** A value that glides towards a target. It keeps its speed when the target changes. */
export interface Spring {
  value: number;
  velocity: number;
  target: number;
}

export const spring = (value: number): Spring => ({ value, velocity: 0, target: value });

const CLOSE = 0.0002;
const SLOW = 0.002;

/**
 * Moves a critically damped spring forward by `dt` seconds: as fast as possible without wobbling.
 * It uses the exact solution, so the path is the same at 60 and 120 frames per second.
 * Returns true while it is still moving.
 */
export function step(s: Spring, speed: number, dt: number): boolean {
  const distance = s.value - s.target;
  const drift = s.velocity + speed * distance;
  const decay = Math.exp(-speed * dt);
  s.value = s.target + (distance + drift * dt) * decay;
  s.velocity = (s.velocity - speed * drift * dt) * decay;

  if (Math.abs(s.value - s.target) < CLOSE && Math.abs(s.velocity) < SLOW) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  return true;
}
