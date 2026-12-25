import { describe, expect, it } from 'vitest';
import { loadContent } from './content';
import { hasTimeline } from './times';

const text = { summary: 'What.', detail: 'Why.' };
const topic = (timeline: unknown, ...times: unknown[]) =>
  loadContent({
    title: 'Top', ...text, ...(timeline === undefined ? {} : { timeline }),
    children: times.map((time) => ({ title: 'Inner', ...text, ...(time === undefined ? {} : { time }) })),
  });

describe('reading times', () => {
  it('reads a moment, a stretch of time and a duration', () => {
    expect(topic('minutes', 3, [5, 15]).children.map(({ time }) => time)).toEqual([[3, 3], [5, 15]]);
    expect(topic('durations', 1.7e-8).children[0]?.time).toEqual([1.7e-8, 1.7e-8]);
  });

  it('offers a timeline only when at least two main cards have a time', () => {
    expect(hasTimeline(topic('years', 1862, 1926))).toBe(true);
    expect(hasTimeline(topic('years', 1862, undefined))).toBe(false);
    expect(hasTimeline(topic(undefined, undefined, undefined))).toBe(false);
  });

  it.each([
    ['hours', [], 'Card 0 ("Top"): timeline must be one of minutes, years, durations'],
    [undefined, [3], 'Card 0.0 ("Inner"): time needs a timeline on the top card'],
    ['minutes', [[5, 5]], 'time must end after it starts'],
    ['minutes', [[1, 2, 3]], 'time must be a number or [start, end]'],
    ['years', ['1862'], 'time must be a number or [start, end], not text'],
    ['years', [1e20], 'time must be between -1000000000000 and 1000000000000'],
    ['years', [[0, 1e20]], 'time must be a number or [start, end]'],
    ['durations', [0], 'time must be a number of seconds above 0'],
    ['durations', [[1, 2]], 'time must be a number of seconds above 0'],
  ])('refuses %s with %j', (timeline, times, message) => {
    expect(() => topic(timeline, ...times)).toThrow(message);
  });
});
