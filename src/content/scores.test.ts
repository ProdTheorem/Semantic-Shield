import { describe, expect, it } from 'vitest';
import { loadContent, type Card } from './content';
import { mostSimilar } from './scores';

const text = { summary: 'What.', detail: 'Why.' };
const inner = (more: object = {}) => ({ title: 'Inner', ...text, ...more });
const scores = (values: unknown = [1, 0, 0.5], from: unknown = 'judged') => ({ scores: { values, from } });
const topic = (more: object = {}, child: object = scores()) =>
  loadContent({ title: 'Top', ...text, dimensions: ['One', 'Two', 'Three'], children: [inner(child)], ...more });

describe('reading dimensions and scores', () => {
  it('reads them, and leaves topics without them as they were', () => {
    const top = topic();
    expect(top.dimensions).toEqual(['One', 'Two', 'Three']);
    expect(top.children[0]?.scores).toEqual({ values: [1, 0, 0.5], from: 'judged' });
    const plain = loadContent({ title: 'Top', ...text, children: [inner()] });
    expect('dimensions' in plain || 'scores' in (plain.children[0] ?? {})).toBe(false);
  });

  it('takes a source for measured scores from the card or for the whole topic', () => {
    const measured = scores([0, 0, 0], 'measured');
    expect(() => topic({}, { ...measured, source: 'A book' })).not.toThrow();
    expect(() => topic({ dimensionsSource: 'A book' }, measured)).not.toThrow();
    expect(() => topic({}, measured)).toThrow('Card 0.0 ("Inner"): measured scores need a source');
  });

  it.each([
    [{ dimensions: ['One', 'Two'] }, scores(), 'Card 0 ("Top"): dimensions must be a list of 3 to 6'],
    [{ dimensions: [...'abcdefg'] }, scores(), 'dimensions must be a list of 3 to 6'],
    [{ dimensions: ['One', 'Two', 'x'.repeat(15)] }, scores(), '1 to 14 characters'],
    [{ dimensions: ['One', 'Two', 'One'] }, scores(), 'dimensions must all differ'],
    [{ dimensionsSource: 'x'.repeat(61) }, scores(), 'dimensionsSource must be 1 to 60'],
    [{ dimensions: undefined }, scores(), 'Card 0.0 ("Inner"): scores need dimensions on the top card'],
    [{ dimensions: undefined, dimensionsSource: 'A' }, {}, 'dimensionsSource needs dimensions'],
    [{ dimensonsSource: 'A' }, {}, 'did you mean dimensionsSource?'],
    [{ ...scores() }, {}, 'Card 0 ("Top"): scores only work on the cards inside'],
    [{}, { dimensions: ['One', 'Two', 'Three'] }, 'Card 0.0 ("Inner"): dimensions only works on the top card'],
    [{}, { dimensionsSource: 'A' }, 'dimensionsSource only works on the top card'],
    [{}, { score: {} }, 'unknown field "score" (did you mean scores?)'],
    [{}, { scores: [1, 0, 0] }, 'scores must be an object, not a list'],
    [{}, { scores: { values: [1, 0, 0], from: 'judged', form: 1 } }, 'scores: unknown field "form"'],
    [{}, scores([1, 0, 0], 'guessed'), 'from must be measured or judged'],
    [{}, scores([1, 0]), 'a list of 3, one for each dimension'],
    [{}, scores([1, 0, 1.1]), 'each score must be between 0 and 1'],
    [{}, scores([1, 0, '1']), 'each score must be between 0 and 1'],
  ])('names the mistake in %j %j', (top, child, problem) => {
    expect(() => topic(top, child)).toThrow(problem);
  });
});

describe('the most similar card', () => {
  const card = (values?: number[]): Pick<Card, 'scores'> => (values ? { scores: { values, from: 'judged' } } : {});

  it('is the nearest scored one', () => {
    const [one, far, near, none] = [card([0, 0, 0]), card([1, 1, 1]), card([0, 0.2, 0]), card()];
    expect(mostSimilar(one, [none, far, one, near])).toBe(near);
  });

  it('is the earlier one on a tie, even with rounding', () => {
    const [one, first, second] = [card([0.2, 0.2]), card([0.3, 0.2]), card([0.1, 0.2])];
    expect(mostSimilar(one, [one, first, second])).toBe(first);
    expect(mostSimilar(one, [second, one, first])).toBe(second);
  });

  it('is undefined when the card is alone or has no scores', () => {
    const one = card([1]);
    expect(mostSimilar(one, [one, card()])).toBeUndefined();
    expect(mostSimilar(card(), [one])).toBeUndefined();
  });
});
