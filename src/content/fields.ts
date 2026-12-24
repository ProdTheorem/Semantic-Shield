/** Every field a content file may use. A new field has to be added here too. */
export const FIELDS = [
  'title', 'label', 'summary', 'detail', 'share', 'children', 'key', 'links', 'kind', 'measures', 'source',
  'dimensions', 'dimensionsSource', 'scores', 'timeline', 'time',
] as const;

/** A misspelling further than this from every field gets no suggestion. */
const CLOSE = 2;

/** How many letters have to be added, removed or changed to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = Number(a[i - 1] !== b[j - 1]);
      next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + change));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** The field a misspelled name was probably meant to be, if one is close. */
function meant(wrong: string, fields: readonly string[]): string | undefined {
  const written = wrong.toLowerCase();
  const [best] = fields.map((field) => ({ field, far: distance(written, field) })).sort((a, b) => a.far - b.far);
  return best && best.far <= CLOSE && best.far < written.length ? best.field : undefined;
}

/** Says which fields are not among the known ones, if any. */
export function unknownFields(source: Record<string, unknown>, fields: readonly string[]): string | undefined {
  const said = Object.keys(source)
    .filter((field) => !fields.includes(field))
    .map((field) => {
      const guess = meant(field, fields);
      return `unknown field "${field}"${guess ? ` (did you mean ${guess}?)` : ''}`;
    });
  return said.length > 0 ? said.join(', ') : undefined;
}

/** Stops at fields the engine does not know, which it would otherwise silently leave out. */
export function checkFields(source: Record<string, unknown>, name: string): void {
  const unknown = unknownFields(source, FIELDS);
  if (unknown) throw new Error(`${name}: ${unknown}`);
}

/** What a value is, in the words an error message uses. */
export function kind(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'a list';
  if (typeof value === 'object') return 'an object';
  if (typeof value === 'string') return 'text';
  return typeof value === 'number' ? 'a number' : 'true or false';
}
