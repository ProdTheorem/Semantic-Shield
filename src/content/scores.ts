/** Dimensions let cards be compared: the top card names them, and cards inside are scored on each. */
import { kind } from './fields';

export interface Scores {
  /** One value from 0 to 1 per dimension, in the order of the top card. */
  values: number[];
  from: 'measured' | 'judged';
}

export interface Scored {
  /** Only on the top card. */
  dimensions?: string[];
  /** Only on the top card: where the measured scores of the whole topic come from. */
  dimensionsSource?: string;
  scores?: Scores;
}

const COUNT = { min: 3, max: 6 };
const LENGTH = { dimension: 14, source: 60 };

const isShort = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

/** Reads the fields of one card. `topic` is what the top card said, and left out for the top card itself. */
export function readScored(raw: Record<string, unknown>, card: string, topic?: Scored): Scored {
  if (!topic) {
    if (raw.scores !== undefined) throw new Error(`${card}: scores only work on the cards inside the top card`);
    return readTop(raw, card);
  }
  for (const field of ['dimensions', 'dimensionsSource']) {
    if (raw[field] !== undefined) throw new Error(`${card}: ${field} only works on the top card`);
  }
  if (raw.scores === undefined) return {};
  const scores = readValues(raw.scores, card, topic.dimensions);
  if (scores.from === 'measured' && raw.source === undefined && topic.dimensionsSource === undefined) {
    throw new Error(`${card}: measured scores need a source, or a dimensionsSource on the top card`);
  }
  return { scores };
}

function readTop({ dimensions, dimensionsSource }: Record<string, unknown>, card: string): Scored {
  if (dimensions === undefined) {
    if (dimensionsSource !== undefined) throw new Error(`${card}: dimensionsSource needs dimensions`);
    return {};
  }
  const names = Array.isArray(dimensions) ? (dimensions as unknown[]) : [];
  if (names.length < COUNT.min || names.length > COUNT.max) {
    throw new Error(`${card}: dimensions must be a list of ${COUNT.min} to ${COUNT.max} names`);
  }
  if (!names.every((name) => isShort(name, LENGTH.dimension))) {
    throw new Error(`${card}: each dimension must be 1 to ${LENGTH.dimension} characters`);
  }
  if (new Set(names).size < names.length) throw new Error(`${card}: dimensions must all differ`);
  if (dimensionsSource === undefined) return { dimensions: names };
  if (!isShort(dimensionsSource, LENGTH.source)) {
    throw new Error(`${card}: dimensionsSource must be 1 to ${LENGTH.source} characters`);
  }
  return { dimensions: names, dimensionsSource };
}

function readValues(raw: unknown, card: string, dimensions: readonly string[] | undefined): Scores {
  if (!dimensions) throw new Error(`${card}: scores need dimensions on the top card`);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${card}: scores must be an object, not ${kind(raw)}`);
  }
  const { values, from, ...rest } = raw as Record<string, unknown>;
  const [unknown] = Object.keys(rest);
  if (unknown !== undefined) throw new Error(`${card}, scores: unknown field "${unknown}"`);
  if (from !== 'measured' && from !== 'judged') throw new Error(`${card}: scores.from must be measured or judged`);
  if (!Array.isArray(values) || values.length !== dimensions.length) {
    throw new Error(`${card}: scores.values must be a list of ${dimensions.length}, one for each dimension`);
  }
  if (!values.every((value): value is number => typeof value === 'number' && value >= 0 && value <= 1)) {
    throw new Error(`${card}: each score must be between 0 and 1`);
  }
  return { values, from };
}

/** Cards that differ more than this, on average per dimension, are not alike. */
const ALIKE = 0.25;

/** The other scored card with the closest scores, the earlier one on a tie. Undefined when none is alike. */
export function mostSimilar<T extends Pick<Scored, 'scores'>>(one: T, all: readonly T[]): T | undefined {
  const mine = one.scores?.values;
  let best: T | undefined;
  if (!mine) return best;
  let nearest = ALIKE * Math.sqrt(mine.length) + 1e-6;
  for (const other of all) {
    if (other === one || !other.scores) continue;
    const far = Math.hypot(...other.scores.values.map((value, index) => value - (mine[index] ?? 0)));
    // The margin keeps rounding from breaking a tie.
    if (far < nearest - 1e-9) {
      best = other;
      nearest = far;
    }
  }
  return best;
}
