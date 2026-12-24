import { expect, it } from 'vitest';
import { loadContent } from '../content/content';
import { sparkValues } from './extras';

const card = (share?: number) => ({ title: 'T', summary: 'S', detail: 'D', ...(share === undefined ? {} : { share }) });
const spark = (...shares: (number | undefined)[]) =>
  sparkValues(loadContent({ ...card(), children: shares.map((share) => card(share)) }));

it('compares the inner cards with the largest one', () => {
  expect(spark(0.2, 0.4, 0.1)).toEqual([0.5, 1, 0.25]);
});

it('keeps a missing number apart from zero', () => {
  expect(spark(0, 0.4, undefined)).toEqual([0, 1, undefined]);
});

it.each([[[]], [[0.5]], [[0.5, undefined]], [[0, 0]]])('shows nothing when there is nothing to compare: %j', (shares) => {
  expect(spark(...shares)).toEqual([]);
});
