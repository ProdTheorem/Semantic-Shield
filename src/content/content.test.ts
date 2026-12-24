import { describe, expect, it } from 'vitest';
import oneSecond from '../../content/one-second.json';
import { loadContent, type Card } from './content';

const valid = { title: 'A', summary: 'B', detail: 'C' };

describe('loadContent', () => {
  it('loads One second with 21 uniquely identified cards', () => {
    const ids: string[] = [];
    const visit = (card: Card): void => {
      ids.push(card.id);
      card.children.forEach(visit);
    };
    visit(loadContent(oneSecond));
    expect(ids).toHaveLength(21);
    expect(new Set(ids).size).toBe(21);
  });

  it('accepts every file in the content folder', () => {
    const files = import.meta.glob<unknown>('../../content/*.json', { eager: true, import: 'default' });
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(2);
    for (const [path, raw] of Object.entries(files)) expect(() => loadContent(raw), path).not.toThrow();
  });

  it.each([
    ['a missing title', { ...valid, title: undefined }],
    ['text that is too long', { ...valid, summary: 'x'.repeat(91) }],
    ['a share above 1', { ...valid, share: 2 }],
    ['children that are not a list', { ...valid, children: 'none' }],
    ['a broken inner card', { ...valid, children: [null] }],
  ])('rejects %s', (_name, raw) => {
    expect(() => loadContent(raw)).toThrow(/^Card 0/);
  });
});

const message = (raw: unknown): string => {
  try {
    loadContent(raw);
  } catch (error) {
    return (error as Error).message;
  }
  return 'loaded';
};

describe('unknown fields', () => {
  it.each([
    ['childern', 'children'],
    ['titel', 'title'],
    ['Summary', 'summary'],
    ['sumary', 'summary'],
    ['lable', 'label'],
    ['link', 'links'],
  ])('suggests what %s was meant to be', (wrong, right) => {
    expect(message({ ...valid, [wrong]: 'x' })).toContain(`unknown field "${wrong}" (did you mean ${right}?)`);
  });

  it('reports a field that is like no other without a guess', () => {
    expect(message({ ...valid, colour: 'red' })).toBe('Card 0 ("A"): unknown field "colour"');
  });

  it('names an inner card by position and title', () => {
    const inner = { ...valid, title: 'Inner', childern: [valid] };
    expect(message({ ...valid, children: [valid, inner] })).toMatch(/^Card 0\.1 \("Inner"\): unknown field "childern"/);
  });

  it('names a card with a misspelled title by position', () => {
    expect(message({ summary: 'B', detail: 'C', titel: 'A' })).toBe('Card 0: unknown field "titel" (did you mean title?)');
  });
});

describe('wrong types', () => {
  it.each([
    [{ title: undefined }, 'Card 0: needs a title'],
    [{ title: 5 }, 'Card 0: title must be text, not a number'],
    [{ title: '  ' }, 'Card 0: title is empty'],
    [{ summary: ['B'] }, 'Card 0 ("A"): summary must be text, not a list'],
    [{ label: null }, 'Card 0 ("A"): label must be text, not null'],
    [{ share: '0.5' }, 'Card 0 ("A"): share must be a number from 0 to 1, not text'],
    [{ share: 2 }, 'Card 0 ("A"): share must be a number from 0 to 1, not 2'],
    [{ children: {} }, 'Card 0 ("A"): children must be a list of cards, not an object'],
    [{ children: [[]] }, 'Card 0.0 must be an object, not a list'],
  ])('says what is wrong with %o', (change, expected) => {
    expect(message({ ...valid, ...change })).toBe(expected);
  });
});

it.each(['measures', 'source', 'picture'])('refuses %s on a card with inner cards, where it would not show', (field) => {
  expect(message({ ...valid, [field]: 'x', children: [valid] })).toBe(`Card 0 ("A"): ${field} only works on a card without children`);
});
