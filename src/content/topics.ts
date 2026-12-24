import { loadContent, type Card } from './content';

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
      loaded.topics.set(name, loadContent(parse(text)));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      loaded.broken.push({ name, problem: `content/${name}.json: ${why}` });
    }
  }
  return loaded;
}

function parse(text: string): unknown {
  try {
    // Some editors put an invisible mark at the start of a file.
    return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown;
  } catch (error) {
    throw new Error(`not valid JSON: ${(error as Error).message}`, { cause: error });
  }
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
