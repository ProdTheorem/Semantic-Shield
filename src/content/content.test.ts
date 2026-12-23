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
