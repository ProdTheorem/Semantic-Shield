/** What sort of thing a card is about, shown as an icon. */
export const KINDS = ['moment', 'step', 'idea', 'item', 'person', 'scene', 'movie', 'book', 'number', 'folder', 'file', 'function'] as const;
export type Kind = (typeof KINDS)[number];

/** One measured line in an open card: a name, a bar from 0 to 1, and the number in words. */
export interface Measure {
  name: string;
  value: number;
  label: string;
}

/** The parts of a card that only say more about it. All are optional. */
export interface Extras {
  kind?: Kind;
  measures?: Measure[];
  /** Where the card's facts or numbers come from. */
  source?: string;
}

const MEASURES = { min: 2, max: 5 };
const LENGTH = { name: 20, label: 14, source: 60 };

const isShort = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

export function readExtras(raw: Record<string, unknown>, card: string): Extras {
  const { kind, measures, source } = raw;
  const extras: Extras = {};
  if (kind !== undefined) {
    const known = KINDS.find((name) => name === kind);
    if (!known) throw new Error(`${card}: kind must be one of ${KINDS.join(', ')}`);
    extras.kind = known;
  }
  if (source !== undefined) {
    if (!isShort(source, LENGTH.source)) throw new Error(`${card}: source must be 1 to ${LENGTH.source} characters`);
    extras.source = source;
  }
  if (measures !== undefined) {
    if (!Array.isArray(measures) || measures.length < MEASURES.min || measures.length > MEASURES.max) {
      throw new Error(`${card}: measures must be a list of ${MEASURES.min} to ${MEASURES.max}`);
    }
    extras.measures = measures.map((measure: unknown, index) => readMeasure(measure, `${card}, measure ${index + 1}`));
  }
  return extras;
}

function readMeasure(raw: unknown, place: string): Measure {
  if (typeof raw !== 'object' || raw === null) throw new Error(`${place} is not an object`);
  const { name, value, label, ...rest } = raw as Record<string, unknown>;
  const [unknown] = Object.keys(rest);
  if (unknown !== undefined) throw new Error(`${place}: unknown field "${unknown}"`);
  if (!isShort(name, LENGTH.name)) throw new Error(`${place}: name must be 1 to ${LENGTH.name} characters`);
  if (!isShort(label, LENGTH.label)) throw new Error(`${place}: label must be 1 to ${LENGTH.label} characters`);
  if (typeof value !== 'number' || !(value >= 0 && value <= 1)) throw new Error(`${place}: value must be between 0 and 1`);
  return { name, value, label };
}
