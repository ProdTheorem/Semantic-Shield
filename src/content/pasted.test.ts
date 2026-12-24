import { describe, expect, it } from 'vitest';
import { LIMITS, readPasted } from './pasted';

const card = (title: string, children: unknown[] = []) => ({ title, summary: 'B', detail: 'C', children });
const tea = JSON.stringify(card('Tea', [card('Boil {the} water'), card('Steep')]), null, 2);
const message = (text: string): string => {
  try {
    readPasted(text);
  } catch (error) {
    return (error as Error).message;
  }
  return 'loaded';
};

describe('finding the topic in a pasted answer', () => {
  it.each([
    ['the JSON alone', tea],
    ['JSON on one line', JSON.stringify(JSON.parse(tea))],
    ['a code block', `\`\`\`json\n${tea}\n\`\`\``],
    ['a code block with text around it', `Here is {your} file:\n\n\`\`\`json\n${tea}\n\`\`\`\n\n| Card | Claim |\n|---|---|\n| Tea | {ok} |`],
    ['a code block that lost its end', `\`\`\`json\n${tea}`],
    ['the longest of several code blocks', `\`\`\`json\n{ "title": "x" }\n\`\`\`\nand\n\`\`\`\n${tea}\n\`\`\``],
    ['Windows line endings', `Here:\r\n\`\`\`json\r\n${tea.replaceAll('\n', '\r\n')}\r\n\`\`\`\r\n`],
    ['text around it, without a code block', `Here you go. Use {braces} well.\n${tea}\nHope this helps {you}!`],
    ['an invisible mark at the start', `\uFEFF${tea}`],
  ])('reads %s', (_what, text) => {
    const { card: root, json } = readPasted(text);
    expect(root.title).toBe('Tea');
    expect(root.children.map((child) => child.title)).toEqual(['Boil {the} water', 'Steep']);
    expect(JSON.parse(json)).toEqual(JSON.parse(tea));
  });

  it('counts the lines of what was pasted, not of the JSON in it', () => {
    const text = 'Here:\n\n```json\n{\n  "title": "Tea",\n}\n```\nBye';
    expect(message(text)).toBe('not valid JSON: line 5: a comma too many, before the }');
  });

  it('does not lose the rest of a card that closes too early', () => {
    const text = 'Here:\n{ "title": "A", "summary": "B", "detail": "C" }, "children": [{ "title": "D" }] }';
    expect(message(text)).toMatch(/line 2: there is more text after the end/);
  });

  it('says when the end is missing, also with text after it', () => {
    expect(message('Here:\n{ "title": "A", "children": [{ "title": "B" }]\nBye')).toMatch(/line 2: the text stops/);
  });

  it.each([
    ['nothing', ' \n', /nothing here yet/],
    ['text without a topic', 'Here is the tree. OK?', /no topic in this text/],
    ['a list', '[]', /^Card 0 must be an object, not a list$/],
    ['a misspelled field', '{ "titel": "A" }', /did you mean title\?/],
  ])('explains %s', (_what, text, expected) => {
    expect(message(text)).toMatch(expected);
  });
});

describe('limits', () => {
  const nested = (levels: number): object => (levels === 0 ? card('x') : card('x', [nested(levels - 1)]));

  it('takes a topic right at each limit, and nothing over it', () => {
    expect(message(JSON.stringify(nested(LIMITS.depth)))).toBe('loaded');
    expect(message(JSON.stringify(nested(LIMITS.depth + 1)))).toMatch(/at most 8 levels/);

    const wide = (count: number) => JSON.stringify(card('x', Array.from({ length: count }, () => card('y'))));
    expect(message(wide(LIMITS.inner))).toBe('loaded');
    expect(message(wide(LIMITS.inner + 1))).toMatch(/has 41 cards inside it/);

    // 1 + 13 + 13 * 22 = 300.
    const groups = Array.from({ length: 13 }, () => card('y', Array.from({ length: 22 }, () => card('z'))));
    expect(message(JSON.stringify(card('x', groups)))).toBe('loaded');
    groups[0]?.children.push(card('z'));
    expect(message(JSON.stringify(card('x', groups)))).toMatch(/more than 300 cards/);
  });

  it('refuses a text that is too long before reading it', () => {
    expect(message(tea.padEnd(LIMITS.characters))).toBe('loaded');
    expect(message(tea.padEnd(LIMITS.characters + 1))).toBe('This is 501 KB, and a topic can be at most 500 KB.');
  });

  it('answers extremely deep and strange files with a message', () => {
    const deep = `${'{"children":['.repeat(30_000)}${']}'.repeat(30_000)}`;
    expect(message(deep)).toMatch(/at most 8 levels/);
    expect(message('{"a'.repeat(100_000))).toMatch(/line 1, character/);
    expect(message('{"__proto__": {"title": "A"}, "title": "A", "summary": "B", "detail": "C"}')).toMatch(/unknown field "__proto__"/);
  });
});
