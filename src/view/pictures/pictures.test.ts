import { expect, it } from 'vitest';
import { PICTURES as NAMES } from '../../content/extras';
import { PICTURES } from './all';

const all = NAMES.map((name) => ({ name, ...PICTURES[name] }));

it.each(all)('$name moves only parts it has, through moments in order', ({ shapes, moves, loop, still }) => {
  expect(still).toBeGreaterThanOrEqual(0);
  expect(still).toBeLessThanOrEqual(loop);
  for (const { part, moments } of moves) {
    expect(shapes).toMatch(new RegExp(`class="[^"]*\\b${part}(?![\\w-])[^"]*"`));
    const times = moments.map(([ms]) => ms);
    expect(times, part).toEqual([...times].sort((a, b) => a - b));
    // So that a part never falls back to how it was drawn, in the middle of a loop.
    expect([times[0], times.at(-1)], part).toEqual([0, loop]);
  }
});

it.each(all)('$name never lights up more than three times in a second', ({ moves, loop }) => {
  for (const { part, moments } of moves) {
    // The arrows that show the current drift gently, and are not flashes.
    const starts = moments.flatMap(([ms, { opacity = 1 }], i) => {
      const [before, { opacity: earlier = 1 }] = moments[i - 1] ?? [0, {}];
      return opacity > earlier && ms >= before ? [before] : [];
    });
    const twice = [...starts, ...starts.map((ms) => ms + loop)];
    const most = Math.max(0, ...twice.map((from) => twice.filter((ms) => ms >= from && ms < from + 1000).length));
    // Rising in several steps counts as several, so this is stricter than it has to be.
    expect(most, part).toBeLessThanOrEqual(3);
  }
});

it.each(all)('$name says so wherever it is slowed down', ({ labels, movesFrom }) => {
  const slowed = labels.filter(({ text }) => text.includes('× slower'));
  // Nothing slowed down may move before the label shows, and only slowed drawings have to wait.
  expect(movesFrom === 2).toBe(slowed.length > 0);
  for (const { from } of slowed) expect(from).toBe(2);
});

it('beats, blinks, falls and travels at the speeds the cards give', () => {
  const at = (name: keyof typeof PICTURES, part: string) => PICTURES[name].moves.find((move) => move.part === part)?.moments ?? [];
  expect(PICTURES['heart-pushes'].loop).toBe(800);
  // The walls close from the start of the beat and have finished at 0.3 s.
  expect(at('heart-pushes', 'wall-left').map(([ms]) => ms)).toContain(300);
  const lid = at('lid-falls', 'edge').map(([ms]) => ms);
  expect((lid.at(-2) ?? 0) - (lid[1] ?? 0)).toBeCloseTo(300);
  const [, leaves, arrives] = at('light-second', 'pulse').map(([ms]) => ms);
  // Surface to surface, a little less than the 1.28 s between the centres.
  expect(((arrives ?? 0) - (leaves ?? 0)) / 1000).toBeCloseTo(1.255, 2);
  expect(at('light-wall', 'there').find(([, { transform }]) => transform === 'scale(1)')?.[0]).toBeCloseTo(1668, 0);
});
