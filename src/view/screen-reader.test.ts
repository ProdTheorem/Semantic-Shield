import { describe, expect, it } from 'vitest';
import { loadContent } from '../content/content';
import { spoken } from './screen-reader';

const root = loadContent({
  title: 'Tea',
  label: '5 min',
  summary: 'A cup.',
  detail: 'Two steps.',
  children: [
    {
      title: 'Boil',
      summary: 'Fresh water.',
      detail: 'Soon.',
      source: 'A tin',
      measures: [
        { name: 'Heat', value: 1, label: '100 °C' },
        { name: 'Time', value: 0.5, label: '2 min' },
      ],
    },
    { title: 'Steep', summary: 'Longer?', detail: 'Stronger!' },
  ],
});
const [boil, steep] = root.children;

describe('spoken', () => {
  it('reads all of the card you are in when nothing was said before', () => {
    expect(spoken({ inside: root, chosen: undefined, more: '' })).toBe('Tea, 5 min. A cup. Two steps. 2 cards inside');
  });
  it('names the list only when it is a new one', () => {
    const start = { inside: root, chosen: undefined, more: '' };
    expect(spoken({ inside: root, chosen: boil, more: '' }, start)).toBe('Boil. Fresh water. Soon');
    expect(spoken({ inside: root, chosen: boil, more: '' })).toBe('Tea: Boil. Fresh water. Soon');
  });
  it('does not repeat the text of a card on opening or leaving it', () => {
    if (!boil) throw new Error('No card');
    const list = { inside: root, chosen: boil, more: '' };
    const open = { inside: boil, chosen: undefined, more: '' };
    expect(spoken(open, list)).toBe('Boil, open. Heat: 100 °C, Time: 2 min. Source: A tin');
    expect(spoken(list, open)).toBe('Tea: Boil');
  });
  it('keeps other punctuation and ends with what can be done', () => {
    const more = '. 1 linked card, press Tab';
    expect(spoken({ inside: root, chosen: steep, more })).toBe('Tea: Steep. Longer? Stronger!. 1 linked card, press Tab');
  });
});
