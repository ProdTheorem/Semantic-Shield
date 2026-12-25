/** Times let a topic be shown on one axis: the top card says what sort, and cards inside say when. */
import { kind } from './fields';

/** `durations` compares how long things last, in seconds. The others say when, from a common start. */
export const TIMELINES = ['minutes', 'years', 'durations'] as const;
export type Timeline = (typeof TIMELINES)[number];

export interface Timed {
  /** Only on the top card. */
  timeline?: Timeline;
  /** When it starts and ends. The same twice is a moment, or a duration. */
  time?: [start: number, end: number];
}

/** Reads the fields of one card. `topic` is what the top card said, and left out for the top card itself. */
export function readTimed(raw: Record<string, unknown>, card: string, topic?: Timed): Timed {
  const { timeline, time } = raw;
  if (!topic) {
    if (time !== undefined) throw new Error(`${card}: time only works on the cards inside the top card`);
    if (timeline === undefined) return {};
    const known = TIMELINES.find((name) => name === timeline);
    if (!known) throw new Error(`${card}: timeline must be one of ${TIMELINES.join(', ')}`);
    return { timeline: known };
  }
  if (timeline !== undefined) throw new Error(`${card}: timeline only works on the top card`);
  if (time === undefined) return {};
  if (!topic.timeline) throw new Error(`${card}: time needs a timeline on the top card`);
  if (topic.timeline === 'durations') {
    if (!isNumber(time) || time <= 0) throw new Error(`${card}: time must be a number of seconds above 0, and at most ${LARGEST}`);
    return { time: [time, time] };
  }
  if (isNumber(time)) return { time: [time, time] };
  const [start, end, ...more] = Array.isArray(time) ? (time as unknown[]) : [];
  if (!isNumber(start) || !isNumber(end) || more.length > 0) {
    throw new Error(
      typeof time === 'number'
        ? `${card}: time must be between -${LARGEST} and ${LARGEST}`
        : `${card}: time must be a number or [start, end], not ${kind(time)}`,
    );
  }
  if (end <= start) throw new Error(`${card}: time must end after it starts`);
  return { time: [start, end] };
}

/** Far more than any topic needs. Beyond it, whole numbers run out and the axis could not count its steps. */
const LARGEST = 1e12;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) <= LARGEST;

/** Fewer than two times on the main cards make no timeline. */
export const hasTimeline = (root: Timed & { children: readonly Timed[] }): boolean =>
  root.timeline !== undefined && root.children.filter(({ time }) => time).length > 1;
