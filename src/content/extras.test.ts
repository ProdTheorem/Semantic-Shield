import { expect, it } from 'vitest';
import { readExtras } from './extras';

const line = { name: 'Squeezing', value: 0.3, label: '0.3 s' };

it('leaves everything out when nothing is written', () => {
  expect(readExtras({ title: 'Tea' }, 'Card 0')).toEqual({});
});

it('reads a kind, measures, a source and a picture', () => {
  const extras = { kind: 'step', measures: [line, line], source: 'src/main.ts', picture: 'heart-valves' };
  expect(readExtras(extras, 'Card 0')).toEqual(extras);
});

it.each([
  [{ kind: 'stepp' }, /Card 0\.1: kind must be one of/],
  [{ source: '' }, /Card 0\.1: source/],
  [{ picture: 'hart' }, /Card 0\.1: there is no picture named "hart"\. Choose from heart-valves, /],
  [{ picture: 3 }, /Card 0\.1: there is no picture named a number/],
  [{ measures: [line] }, /Card 0\.1: measures must be a list of 2 to 5/],
  [{ measures: [line, { ...line, value: 30 }] }, /measure 2: value must be between 0 and 1/],
  [{ measures: [line, { ...line, value: NaN }] }, /measure 2: value/],
  [{ measures: [{ ...line, valeu: 1 }, line] }, /measure 1: unknown field "valeu"/],
])('names the card and the mistake in %j', (raw, message) => {
  expect(() => readExtras(raw, 'Card 0.1')).toThrow(message);
});
