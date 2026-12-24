/** Where a text stops being JSON, and why, in words for its author. */
interface Mistake {
  at: number;
  why: string;
}

/** A mistake in the JSON itself, with the line it is on when that could be worked out. */
export class JsonError extends Error {
  constructor(
    message: string,
    /** The line, counted from 1. */
    readonly line: number | undefined,
    cause: unknown,
  ) {
    super(`not valid JSON: ${message}`, { cause });
  }
}

/** In a line longer than this the line number alone does not help much. */
const LONG_LINE = 200;

/** Reads the JSON between two places in a text. Lines are counted from the start of the whole text. */
export function parseJson(text: string, start = 0, end = text.length): unknown {
  const json = text.slice(start, end);
  try {
    return JSON.parse(json) as unknown;
  } catch (error) {
    // Browsers word their own messages differently, and Safari's have no position.
    const mistake = findMistake(json);
    if (!mistake) throw new JsonError((error as Error).message, undefined, error);
    const at = start + mistake.at;
    const lineStart = text.lastIndexOf('\n', at - 1) + 1;
    const line = text.slice(0, lineStart).split('\n').length;
    const lineEnd = text.indexOf('\n', at);
    const long = (lineEnd < 0 ? text.length : lineEnd) - lineStart > LONG_LINE;
    const where = `line ${line}${long ? `, character ${at - lineStart + 1}` : ''}`;
    throw new JsonError(`${where}: ${mistake.why}`, line, error);
  }
}

const WORD = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y;

/** Walks through the text like a parser does, and stops at the first thing that cannot be there. */
function findMistake(text: string): Mistake | undefined {
  /** The brackets that are open, as the ones that will close them. */
  const open: string[] = [];
  let next: 'value' | 'name' | 'colon' | 'comma' = 'value';
  /** Set right after an opening bracket, where it may also close. */
  let fresh = false;
  let comma = 0;
  let before = 0;
  let at = 0;

  const matches = (pattern: RegExp): number => {
    pattern.lastIndex = at;
    return pattern.exec(text)?.[0].length ?? 0;
  };

  for (;;) {
    while (' \t\n\r'.includes(text[at] ?? 'end')) at++;
    const char = text[at];
    const closing = open.at(-1);
    if (char === undefined) {
      if (next === 'comma' && open.length === 0) return undefined;
      return { at: Math.max(0, before - 1), why: 'the text stops before the JSON is complete' };
    }
    if (next === 'comma' && open.length === 0) return { at, why: 'there is more text after the end of the JSON' };
    if ('“”„‘’'.includes(char)) return { at, why: `a curly quote (${char}) where JSON needs a straight one (")` };
    if (char === '/') return { at, why: 'a comment, which JSON does not allow' };

    if (char === '}' || char === ']') {
      if (next === 'comma' || fresh) {
        if (char !== closing) return { at, why: `${char} where ${closing ?? 'a value'} was expected` };
        open.pop();
        next = 'comma';
        fresh = false;
        before = ++at;
        continue;
      }
      if (text[comma] === ',' && before === comma + 1) return { at: comma, why: `a comma too many, before the ${char}` };
      return { at, why: `a value is missing before the ${char}` };
    }

    if (next === 'comma') {
      if (char !== ',') {
        const why = '"{['.includes(char)
          ? 'a comma is missing at the end'
          : 'a comma is missing, or a quote inside a text is not written as \\"';
        return { at: before - 1, why };
      }
      comma = at;
      next = closing === '}' ? 'name' : 'value';
      before = ++at;
      continue;
    }
    if (next === 'colon') {
      if (char !== ':') return { at: before - 1, why: 'a colon is missing after the name of a field' };
      next = 'value';
      before = ++at;
      continue;
    }
    if (char === ',') return { at, why: 'a comma too many' };

    if (char === '"') {
      const from = at++;
      while (text[at] !== '"') {
        const code = text.charCodeAt(at);
        // NaN, past the end, is not below it either.
        if (!(code >= 32)) return { at: from, why: 'a text is not closed with " on the same line' };
        if (text[at] !== '\\') at++;
        else {
          const length = matches(ESCAPE);
          if (length === 0) return { at, why: 'a backslash that JSON does not know. Write \\\\ for a real one' };
          at += length;
        }
      }
      at++;
      next = next === 'name' ? 'colon' : 'comma';
    } else if (next === 'name') {
      return { at, why: 'the name of a field must be in straight quotes, like "title"' };
    } else if (char === '{' || char === '[') {
      open.push(char === '{' ? '}' : ']');
      next = char === '{' ? 'name' : 'value';
      fresh = true;
      before = ++at;
      continue;
    } else {
      const length = matches(WORD);
      if (length === 0) return { at, why: 'text must be in straight quotes, like "this"' };
      at += length;
      next = 'comma';
    }
    fresh = false;
    before = at;
  }
}
