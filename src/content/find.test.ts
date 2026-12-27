import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadContent } from './content';
import { findCards } from './find';

const root = loadContent(JSON.parse(readFileSync(new URL('../../content/movies-and-books.json', import.meta.url), 'utf8')));
const titles = (typed: string): string[] => findCards(root, typed).map(({ title }) => title);

it.each([
  ['inter', 'Interstellar'],
  ['WALDEN', 'Walden'],
  ['war forever', 'The Forever War'],
  ['schindlers', "Schindler's List"],
  ['catch 22', 'Catch-22'],
])('finds "%s"', (typed, title) => {
  expect(titles(typed)[0]).toBe(title);
});

it('finds a book by its author, also without the accents', () => {
  expect(titles('sally rooney')).toEqual(['Normal People']);
  expect(titles('slawinski')).toEqual(['Przygody kanoniera Dolasa']);
});

it('puts titles before texts, and gives both when a movie and a book share one', () => {
  expect(titles('project hail')).toEqual(['Project Hail Mary', 'Project Hail Mary']);
  expect(titles('book')[0]).toBe('Green Book');
  expect(titles('the')).toHaveLength(8);
});

it('finds nothing for a title that is not there, or for no words at all', () => {
  expect(titles('dune')).toEqual([]);
  expect(titles(' - ')).toEqual([]);
});

it('looks in cards inside cards', () => {
  const card = (id: string, title: string, children = [] as typeof root[]) => ({ ...root, id, title, summary: '', children });
  expect(findCards(card('0', 'Top', [card('0.0', 'One', [card('0.0.0', 'Deep')])]), 'deep')[0]?.id).toBe('0.0.0');
});
