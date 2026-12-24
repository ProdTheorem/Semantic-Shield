import { describe, expect, it } from 'vitest';
import { keepTopic, loadOwnTopics, missingTopic, removeTopic } from './own-topics';
import { readPasted } from './pasted';
import { askForFix, promptFor } from './prompt';

/** As much of a browser's storage as the code uses. */
function fakeStorage(): () => Storage {
  const items = new Map<string, string>([['semantic-shield.palette', 'bone']]);
  const storage = {
    get length() { return items.size; },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  return () => storage as unknown as Storage;
}
const topic = (title: string, summary = 'B') => readPasted(JSON.stringify({ title, summary, detail: 'C' }));

describe('own topics', () => {
  it('are kept, replaced by one with the same title, and removed', () => {
    const storage = fakeStorage();
    expect(keepTopic(topic('Tea'), storage)).toBe('own-1');
    expect(keepTopic(topic('Coffee'), storage)).toBe('own-2');
    expect(keepTopic(topic('Tea', 'Better'), storage)).toBe('own-1');
    expect([...loadOwnTopics(storage).topics].map(([name, card]) => [name, card.summary])).toEqual([['own-1', 'Better'], ['own-2', 'B']]);
    removeTopic('own-1', storage);
    expect([...loadOwnTopics(storage).topics.keys()]).toEqual(['own-2']);
    expect(keepTopic(topic('Milk'), storage)).toBe('own-3');
  });

  it('names one that does not load any more, keeps the others and never writes over it', () => {
    const storage = fakeStorage();
    storage().setItem('semantic-shield.own-topic.own-1', '{ "title": "A", }');
    expect(keepTopic(topic('Tea'), storage)).toBe('own-2');
    const own = loadOwnTopics(storage);
    expect([...own.topics.keys()]).toEqual(['own-2']);
    expect(own.broken).toEqual([{ name: 'own-1', problem: expect.stringMatching(/^Your topic own-1 .*line 1: a comma too many/) as string }]);
  });

  it('are simply absent when the browser keeps nothing', () => {
    const blocked = (): Storage => {
      throw new Error('denied');
    };
    expect(loadOwnTopics(blocked).topics.size).toBe(0);
    expect(() => keepTopic(topic('Tea'), blocked)).toThrow(/no room/);
  });

  it('explains an address with an own topic from somewhere else', () => {
    const storage = fakeStorage();
    keepTopic(topic('Tea'), storage);
    const own = loadOwnTopics(storage);
    expect(missingTopic('own-1', own)).toEqual([]);
    expect(missingTopic('one-second', own)).toEqual([]);
    expect(missingTopic('own-7', own)).toHaveLength(1);
  });
});

describe('the prompt', () => {
  it('is the one in docs, with the subject filled in as written', () => {
    const prompt = promptFor('cost of $& and $1');
    expect(prompt).toMatch(/^I want a topic file for a zoomable interface about: cost of \$& and \$1\n/);
    expect(prompt).toContain('WORK IN THIS ORDER');
    expect(prompt).not.toMatch(/\[SUBJECT\]|```|Why each part/);
  });

  it('can be followed by a request to fix a problem', () => {
    expect(askForFix('Card 0: needs a title')).toContain('\nCard 0: needs a title\n');
  });
});
