import { describe, expect, it } from 'vitest';
import { JsonError, parseJson } from './json';

const message = (text: string, start?: number, end?: number): string => {
  try {
    parseJson(text, start, end);
  } catch (error) {
    return (error as Error).message.replace('not valid JSON: ', '');
  }
  return 'parsed';
};

describe('parseJson', () => {
  it('gives what JSON.parse gives', () => {
    const text = '{ "a": [1, -2.5e3, true, null, "\\u00e5 \\"x\\""], "b": {}, "c": [] }';
    expect(parseJson(text)).toEqual(JSON.parse(text));
  });

  it.each([
    ['a comma after the last field', '{\n  "title": "A",\n  "label": "B",\n}', 'line 3: a comma too many, before the }'],
    ['a comma after the last item', '[\n  1,\n\n]', 'line 2: a comma too many, before the ]'],
    ['two commas', '{\n"a": 1,,\n"b": 2 }', 'line 2: a comma too many'],
    ['a missing comma', '{\n  "a": "A"\n  "b": "B"\n}', 'line 2: a comma is missing at the end'],
    ['a quote inside a text', '{\n  "a": "the "best" one"\n}', 'line 2: a comma is missing, or a quote inside a text is not written as \\"'],
    ['a missing colon', '{ "a" "A" }', 'line 1: a colon is missing after the name of a field'],
    ['a missing value', '{ "a": }', 'line 1: a value is missing before the }'],
    ['a name without quotes', '{\n  title: "A" }', 'line 2: the name of a field must be in straight quotes, like "title"'],
    ['a value without quotes', '{ "a": yes }', 'line 1: text must be in straight quotes, like "this"'],
    ['curly quotes', '{\n“a”: 1 }', 'line 2: a curly quote (“) where JSON needs a straight one (")'],
    ['a comment', '{\n  // hi\n}', 'line 2: a comment, which JSON does not allow'],
    ['a text over two lines', '{\n"a": "one\ntwo" }', 'line 2: a text is not closed with " on the same line'],
    ['a wrong backslash', '{ "a": "C:\\dir" }', 'line 1: a backslash that JSON does not know. Write \\\\ for a real one'],
    ['a list closed as an object', '{ "a": [1 }', 'line 1: } where ] was expected'],
    ['an answer that was cut off', '{\n  "a": [\n    { "b": 1 },', 'line 3: the text stops before the JSON is complete'],
    ['an answer cut off inside a text', '{\n  "a": "on', 'line 2: a text is not closed with " on the same line'],
    ['nothing', '', 'line 1: the text stops before the JSON is complete'],
    ['text after the end', '{}\nDone', 'line 2: there is more text after the end of the JSON'],
  ])('says the line and the cause of %s', (_what, text, expected) => {
    expect(message(text)).toBe(expected);
  });

  it('counts lines from the start of the whole text', () => {
    const text = 'Here it is:\n\n{ "a": 1, }\nBye';
    expect(message(text, 13, 24)).toBe('line 3: a comma too many, before the }');
  });

  it('adds the character in a very long line', () => {
    const text = `{ "a": "${'x'.repeat(300)}", }`;
    expect(message(text)).toBe('line 1, character 310: a comma too many, before the }');
  });

  it('finds a cause wherever one character is lost', () => {
    const text = '{"a":[1,{"b":"c\\n"}],"d":true}';
    for (let i = 0; i < text.length; i++) {
      const broken = text.slice(0, i) + text.slice(i + 1);
      try {
        JSON.parse(broken);
      } catch {
        expect(() => parseJson(broken), broken).toThrow(JsonError);
        expect(message(broken), broken).toMatch(/^line 1: /);
      }
    }
  });

  it('survives very deep nesting', () => {
    expect(message('['.repeat(400_000))).toMatch(/the text stops/);
  });
});
