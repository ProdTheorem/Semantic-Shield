import { loadContent, type Card } from './content';
import { parseJson } from './json';

export interface Topics {
  /** The topics that loaded, by file name. */
  topics: Map<string, Card>;
  /** The files that did not, and why. */
  broken: { name: string; problem: string }[];
}

/** Loads every content file on its own, so one broken file does not stop the others. */
export function loadTopics(files: Record<string, string>): Topics {
  const loaded: Topics = { topics: new Map(), broken: [] };
  for (const [path, text] of Object.entries(files)) {
    const name = path.replace(/^.*\/|\.json$/g, '');
    try {
      // Some editors put an invisible mark at the start of a file.
      loaded.topics.set(name, loadContent(parseJson(text.replace(/^\uFEFF/, ''))));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      loaded.broken.push({ name, problem: `content/${name}.json: ${why}` });
    }
  }
  return loaded;
}

/** The topic to show: the asked-for one, else the first topic, else any that loaded. */
export function chooseTopic(
  { topics, broken }: Topics,
  asked: string,
  first: string,
): { name: string; card: Card; notice?: string } | undefined {
  const name = [asked, first, ...topics.keys()].find((candidate) => topics.has(candidate));
  const card = name === undefined ? undefined : topics.get(name);
  if (name === undefined || !card) return undefined;
  if (!broken.some((file) => file.name === asked)) return { name, card };
  return { name, card, notice: `content/${asked}.json is broken, so another topic is shown.` };
}
