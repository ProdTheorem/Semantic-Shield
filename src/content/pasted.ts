import { loadContent, type Card } from './content';
import { parseJson } from './json';

/** What a pasted topic may hold. Files in content/ are ours, and have no such limits. */
export const LIMITS = { characters: 500_000, cards: 300, inner: 40, depth: 8 };

export interface Pasted {
  card: Card;
  /** The JSON alone, without what stood around it. */
  json: string;
}

/** Finds the topic in what a visitor pasted, such as a whole answer from Claude, and checks it. */
export function readPasted(text: string): Pasted {
  if (text.trim() === '') throw new Error('There is nothing here yet. Paste the answer first.');
  checkLength(text.length);
  const [start, end] = isJson(text) ? [0, text.length] : findTopic(text);
  const raw = parseJson(text, start, end);
  // Before anything that calls itself for every level, which a very deep file could bring down.
  checkSize(raw);
  return { card: loadContent(raw), json: text.slice(start, end) };
}

export function checkLength(characters: number): void {
  if (characters <= LIMITS.characters) return;
  throw new Error(`This is ${Math.ceil(characters / 1000)} KB, and a topic can be at most ${LIMITS.characters / 1000} KB.`);
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** Where the longest thing that looks like a topic starts and ends. */
function findTopic(text: string): [number, number] {
  const found = [...fenced(text)];
  if (found.length === 0) found.push(...braced(text));
  const [longest] = found.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  if (!longest) throw new Error('There is no topic in this text. It is the part that starts with { and ends with }.');
  return longest;
}

/** The Markdown code blocks that hold an object. The last one may have lost its end. */
function* fenced(text: string): Generator<[number, number]> {
  const fences = [...text.matchAll(/^[ \t]*```.*$/gm)];
  for (let i = 0; i < fences.length; i += 2) {
    const fence = fences[i];
    if (!fence) return;
    const start = fence.index + fence[0].length;
    const end = fences[i + 1]?.index ?? text.length;
    if (/^\s*\{/.test(text.slice(start, end))) yield [start, end];
  }
}

/** The objects that stand in the text without a code block, each up to the brace that closes it. */
function* braced(text: string): Generator<[number, number]> {
  const opening = /\{\s*["“”'}]/g;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    const start = match.index;
    let end = closingBrace(text, start);
    // Closed too early: the rest of the file must not be left out without a word.
    if (end === undefined || /^\s*[,:\]}"]/.test(text.slice(end, end + 200))) {
      end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')) + 1;
      if (end <= start) end = text.length;
    }
    yield [start, end];
    opening.lastIndex = end;
  }
}

function closingBrace(text: string, start: number): number | undefined {
  let open = 0;
  let quoted = false;
  for (let at = start; at < text.length; at++) {
    const char = text[at];
    if (char === '\\' && quoted) at++;
    else if (char === '"') quoted = !quoted;
    // A text never runs over a line, so one lost quote cannot turn the rest inside out.
    else if (char === '\n') quoted = false;
    else if (quoted) continue;
    else if (char === '{') open++;
    else if (char === '}' && --open === 0) return at + 1;
  }
  return undefined;
}

function checkSize(raw: unknown): void {
  let level: unknown[] = [raw];
  let cards = 0;
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > LIMITS.depth) throw new Error(`Cards can be at most ${LIMITS.depth} levels inside the first one.`);
    cards += level.length;
    if (cards > LIMITS.cards) throw new Error(`This topic has more than ${LIMITS.cards} cards, which is the most that fits.`);
    level = level.flatMap((card) => {
      const children: unknown = (card as { children?: unknown } | null)?.children;
      if (!Array.isArray(children)) return [];
      if (children.length > LIMITS.inner) {
        throw new Error(`A card has ${children.length} cards inside it. At most ${LIMITS.inner} fit.`);
      }
      return children as unknown[];
    });
  }
}
