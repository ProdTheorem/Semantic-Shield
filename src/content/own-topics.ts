import type { Card } from './content';
import { readPasted, type Pasted } from './pasted';

const STORAGE_KEY = 'semantic-shield.own-topic.';
/** Own topics are named own-1, own-2 and so on, in the address and in the menu. */
const NAME = /^own-(\d+)$/;

export interface OwnTopics {
  topics: Map<string, Card>;
  /** Topics that were kept but do not load any more, and why. */
  broken: { name: string; problem: string }[];
}

/** The topics this visitor added, which are kept only in this browser. */
export function loadOwnTopics(storage: () => Storage = () => localStorage): OwnTopics {
  const own: OwnTopics = { topics: new Map(), broken: [] };
  for (const [name, text] of kept(storage)) {
    try {
      // Checked again, because anything on this page can write to the storage.
      own.topics.set(name, readPasted(text).card);
    } catch (error) {
      own.broken.push({ name, problem: `Your topic ${name} does not load any more: ${(error as Error).message}` });
    }
  }
  return own;
}

/** Keeps a topic and gives its name. One with the same title is replaced, so a topic can be corrected. */
export function keepTopic({ card, json }: Pasted, storage: () => Storage = () => localStorage): string {
  const { topics, broken } = loadOwnTopics(storage);
  const same = [...topics].find(([, other]) => other.title === card.title)?.[0];
  const numbers = [...topics.keys(), ...broken.map((topic) => topic.name)].map((name) => Number(NAME.exec(name)?.[1]));
  const name = same ?? `own-${Math.max(0, ...numbers) + 1}`;
  try {
    storage().setItem(STORAGE_KEY + name, json);
  } catch (error) {
    throw new Error('This browser has no room for the topic, or does not let the page keep anything.', { cause: error });
  }
  return name;
}

export function removeTopic(name: string, storage: () => Storage = () => localStorage): void {
  storage().removeItem(STORAGE_KEY + name);
}

/** What to say when the address asks for an own topic that is not in this browser. */
export function missingTopic(asked: string, own: OwnTopics): string[] {
  if (!NAME.test(asked) || own.topics.has(asked) || own.broken.some((topic) => topic.name === asked)) return [];
  return ['This address leads to a topic someone added. It is only in the browser where it was added, so another topic is shown.'];
}

function kept(storage: () => Storage): [string, string][] {
  try {
    const box = storage();
    return Array.from({ length: box.length }, (_, index) => box.key(index) ?? '')
      .filter((key) => key.startsWith(STORAGE_KEY) && NAME.test(key.slice(STORAGE_KEY.length)))
      .map((key): [string, string] => [key.slice(STORAGE_KEY.length), box.getItem(key) ?? ''])
      .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  } catch {
    // Without storage there are no own topics.
    return [];
  }
}
