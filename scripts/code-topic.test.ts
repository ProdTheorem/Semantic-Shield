import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/content';
import { buildTopic, countLines, isSource, MAX_CARDS, readLimits, type Sources, type Text, type TopicCard } from './code-topic-rules';

const limits = { title: 40, label: 14, summary: 90, detail: 220, links: 3 };

/** A description for everything, so a test only has to think about its own rule. */
const describeAll = (paths: string[]): Record<string, Text> =>
  Object.fromEntries(paths.map((path) => [path, { summary: 'What.', detail: 'Why.' }]));

const lines = (count: number): string => 'run();\n'.repeat(count);

const find = (card: TopicCard, title: string): TopicCard | undefined =>
  card.title === title ? card : card.children?.map((child) => find(child, title)).find(Boolean);

const build = (sources: Sources, more: Record<string, Text> = {}) => {
  const folders = Object.keys(sources).flatMap((path) =>
    path.split('/').slice(0, -1).map((_, index, parts) => `${parts.slice(0, index + 1).join('/')}/`),
  );
  return buildTopic(sources, { ...describeAll([...folders, ...Object.keys(sources).filter(isSource)]), ...more }, limits);
};

describe('lines', () => {
  it('counts lines with code, not empty lines or comments', () => {
    const code = '/** Doc. */\nconst a = 1; // why\n\n/*\n more\n*/\nconst b = `x\n\ny ${a} z`;\n';
    expect(countLines('a.ts', code)).toBe(4);
    expect(countLines('a.css', '/* note */\n\na {\n  color: red;\n}\n')).toBe(3);
  });
});

describe('cards', () => {
  it('nests folders, files and exports, leaving out tests and hidden helpers', () => {
    const topic = build(
      {
        'src/zebra.ts': lines(1),
        'src/main.ts': lines(3),
        'src/a/one.ts':
          '/** Adds. Because sums. */\nexport function add() {}\nconst helper = 1;\nexport const LIMIT = 2;\n',
        'src/a/one.test.ts': lines(50),
      },
      { 'src/a/one.ts#add': {} },
    );
    expect(topic.children?.map((card) => card.title)).toEqual(['main.ts', 'a', 'zebra.ts']);
    expect(find(topic, 'one.ts')?.children).toEqual([
      expect.objectContaining({ title: 'add()', label: '1 line', share: 0.143, summary: 'Adds.', detail: 'Because sums.' }),
    ]);
    // The innermost card says what it is, where to find it, and how much of its file it takes up.
    expect(find(topic, 'add()')).toMatchObject({
      kind: 'function',
      source: 'src/a/one.ts',
      measures: [{ name: 'This part', value: 0.333, label: '1 line' }, { name: 'The whole file', value: 1, label: '3 lines' }],
    });
    expect([topic.kind, topic.source, find(topic, 'one.ts')?.kind]).toEqual(['folder', undefined, 'file']);
    expect([topic.label, topic.share, find(topic, 'a')?.label]).toEqual(['7 lines', 1, '3 lines']);
  });

  it('keeps the longest of a long list and says how many are left out', () => {
    const names = Array.from({ length: MAX_CARDS + 2 }, (_, index) => `src/a/f${index}.ts`);
    const topic = build(Object.fromEntries(names.map((path, index) => [path, lines(index + 1)])));
    const folder = find(topic, 'a');
    expect(folder?.children?.map((card) => card.title)).toEqual(names.slice(2).map((path) => path.slice(6)));
    expect(folder?.detail).toBe('Why. 2 smaller ones are not shown.');
    expect(folder?.label).toBe('45 lines');
  });

  it('shows the folder of files that share a name', () => {
    const topic = build({ 'src/a/x.ts': lines(1), 'src/b/x.ts': lines(1) });
    expect(find(topic, 'a/x.ts')).toBeDefined();
    expect(find(topic, 'b/x.ts')).toBeDefined();
  });
});

describe('links', () => {
  const sources: Sources = {
    'src/main.ts': [
      "import { a, b } from './two';",
      "import c from './one';",
      "import './look.css';",
      "import type { d } from './big';",
      "import { readFileSync } from 'node:fs';",
    ].join('\n'),
    'src/one.ts': lines(1),
    'src/two.ts': lines(1),
    'src/big.ts': lines(9),
    'src/look.css': 'a {}',
  };

  it('keeps the three imports that take the most names, then the longest files', () => {
    const topic = build(sources);
    expect(find(topic, 'main.ts')?.links).toEqual(['src/two.ts', 'src/big.ts', 'src/one.ts']);
    expect(find(topic, 'two.ts')?.key).toBe('src/two.ts');
    expect(find(topic, 'look.css')?.key).toBeUndefined();
    expect(() => loadContent(topic)).not.toThrow();
  });

  it('points to the folder when the imported file has no card', () => {
    const many = Array.from({ length: MAX_CARDS }, (_, index) => [`src/a/f${index}.ts`, lines(5)]);
    const topic = build({
      ...Object.fromEntries(many),
      'src/a/small.ts': lines(1),
      'src/a/f0.ts': "import { x } from './small';\nrun();\nrun();\nrun();\nrun();",
      'src/main.ts': "import { x } from './a/small';",
    });
    expect(find(topic, 'main.ts')?.links).toEqual(['src/a/']);
    // From inside that folder the link would only repeat the nesting.
    expect(find(topic, 'f0.ts')?.links).toBeUndefined();
  });
});

describe('descriptions', () => {
  it('names every missing, stale or long one at once, with a line to paste', () => {
    const run = () =>
      buildTopic(
        { 'src/a.ts': 'export function go() {}' },
        { 'src/': { summary: 'x'.repeat(91), detail: 'Why.' }, 'src/gone.ts': {} },
        limits,
      );
    expect(run).toThrow('src/: summary has 91 characters, and there is room for 90');
    expect(run).toThrow('src/a.ts#go: has no summary');
    expect(run).toThrow('src/gone.ts: has a description, but is not in the code any more');
    expect(run).toThrow('"src/a.ts": { "summary": "", "detail": "" },');
  });

  it('reads the length limits from the code that enforces them', () => {
    const code =
      'const MAX_LENGTH = { title: 1, label: 2, summary: 3, detail: 4 };\nexport const MAX_LINKS = 5;';
    expect(readLimits({ 'src/content.ts': code })).toEqual({ title: 1, label: 2, summary: 3, detail: 4, links: 5 });
    expect(() => readLimits({})).toThrow('MAX_LENGTH');
  });
});
