import { readExtras, type Extras } from './extras';
import { connect, readLinks, type Wanted } from './links';

/** One card. Cards can hold more cards, to any depth. */
export interface Card extends Extras {
  id: string;
  title: string;
  /** Short measure shown beside the title, such as "0.8 s". */
  label?: string;
  summary: string;
  detail: string;
  /** Size relative to the whole topic, from 0 to 1, drawn as a bar. */
  share?: number;
  /** Ids of the cards this one points to. Content files name them by `key`. */
  links: string[];
  /** Ids of the cards that point here, leaving out those already in `links`. */
  backlinks: string[];
  children: Card[];
}

/** Limits that keep text inside the space the layout reserves for it. */
const MAX_LENGTH = { title: 40, label: 14, summary: 90, detail: 220 };

/** Checks raw content, gives every card an id based on its position, and connects linked cards. */
export function loadContent(raw: unknown): Card {
  const wanted: Wanted[] = [];
  const root = readCard(raw, '0', wanted);
  connect(wanted);
  return root;
}

function readCard(raw: unknown, id: string, wanted: Wanted[]): Card {
  if (typeof raw !== 'object' || raw === null) throw new Error(`Card ${id} is not an object`);
  const source = raw as Record<string, unknown>;

  const text = (key: keyof typeof MAX_LENGTH): string => {
    const value = source[key];
    if (typeof value !== 'string' || value.trim() === '') throw new Error(`Card ${id} needs a ${key}`);
    if (value.length > MAX_LENGTH[key]) {
      throw new Error(`Card ${id}: ${key} is longer than ${MAX_LENGTH[key]} characters`);
    }
    return value;
  };

  const { share, children = [] } = source;
  if (share !== undefined && (typeof share !== 'number' || share < 0 || share > 1)) {
    throw new Error(`Card ${id}: share must be between 0 and 1`);
  }
  if (!Array.isArray(children)) throw new Error(`Card ${id}: children must be a list`);

  const card: Card = {
    id,
    title: text('title'),
    summary: text('summary'),
    detail: text('detail'),
    ...(source.label === undefined ? {} : { label: text('label') }),
    ...(share === undefined ? {} : { share }),
    ...readExtras(source, id),
    links: [],
    backlinks: [],
    children: children.map((child, index) => readCard(child, `${id}.${index}`, wanted)),
  };
  wanted.push(readLinks(source, card));
  return card;
}
