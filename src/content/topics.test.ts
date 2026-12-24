import { describe, expect, it } from 'vitest';
import { chooseTopic, loadTopics } from './topics';

const good = JSON.stringify({ title: 'Good', summary: 'B', detail: 'C' });
const files = {
  '../content/good.json': good,
  '../content/not-json.json': '{ "title": "A", }',
  '../content/bad-card.json': JSON.stringify({ title: 'A', summary: 'B', detail: 'C', childern: [] }),
};

describe('loadTopics', () => {
  it('keeps the good topics when other files are broken', () => {
    const { topics } = loadTopics(files);
    expect([...topics.keys()]).toEqual(['good']);
    expect(topics.get('good')?.title).toBe('Good');
  });

  it('names each broken file and says what is wrong', () => {
    const { broken } = loadTopics(files);
    expect(broken.map((file) => file.name)).toEqual(['not-json', 'bad-card']);
    expect(broken[0]?.problem).toMatch(/^content\/not-json\.json: not valid JSON: ./);
    expect(broken[1]?.problem).toBe('content/bad-card.json: Card 0 ("A"): unknown field "childern" (did you mean children?)');
  });
});

it('reads a file that starts with a byte-order mark, as some editors save it', () => {
  expect(loadTopics({ '../content/marked.json': `\uFEFF${good}` }).broken).toEqual([]);
});

describe('chooseTopic', () => {
  const loaded = loadTopics(files);

  it('gives the asked-for topic', () => {
    expect(chooseTopic(loaded, 'good', 'other')).toEqual({ name: 'good', card: loaded.topics.get('good') });
  });

  it('says so when the asked-for topic is broken', () => {
    expect(chooseTopic(loaded, 'bad-card', 'good')).toMatchObject({
      name: 'good',
      notice: 'content/bad-card.json is broken, so another topic is shown.',
    });
  });

  it('shows a working topic when the first topic is the broken one', () => {
    expect(chooseTopic(loaded, 'not-json', 'not-json')?.name).toBe('good');
  });

  it('has nothing to show when every file is broken', () => {
    expect(chooseTopic(loadTopics({ '../content/x.json': '' }), 'x', 'x')).toBeUndefined();
  });
});
