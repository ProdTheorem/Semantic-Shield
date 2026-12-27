import { readExtras, type Extras } from './extras';
import { checkFields, kind } from './fields';
import { connect, readLinks, readLinkSorts, type Wanted } from './links';
import { readScored, type Scored } from './scores';

/** One card. Cards can hold more cards, to any depth. */
export interface Card extends Extras, Scored {
  id: string;
  title: string;
  /** The author's own name for the card, for links and web addresses. */
  key?: string;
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
  /** Why this card and another are related, by the other card's id, from whichever end wrote it. */
  reasons: Record<string, string>;
  /** What sorts of link this topic has, by name. Only on the top card. */
  linkSorts?: string[];
  /** Which of those each connection is, by the other card's id. */
  sorts: Record<string, number>;
  children: Card[];
}

/** Limits that keep text inside the space the layout reserves for it. */
const MAX_LENGTH = { title: 40, label: 14, summary: 90, detail: 220 };

/** Checks raw content, gives every card an id based on its position, and connects linked cards. */
export function loadContent(raw: unknown): Card {
  const wanted: Wanted[] = [];
  const root = readCard(raw, '0', wanted);
  connect(wanted, root.linkSorts);
  return root;
}

function readCard(raw: unknown, id: string, wanted: Wanted[], topic?: Scored): Card {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`Card ${id} must be an object, not ${kind(raw)}`);
  }
  const source = raw as Record<string, unknown>;
  const { title } = source;
  const name = typeof title === 'string' && title.trim() !== '' ? `Card ${id} ("${title}")` : `Card ${id}`;
  // First, so that "titel" is reported as a misspelling and not as a missing title.
  checkFields(source, name);

  const text = (key: keyof typeof MAX_LENGTH): string => {
    const value = source[key];
    if (value === undefined) throw new Error(`${name}: needs a ${key}`);
    if (typeof value !== 'string') throw new Error(`${name}: ${key} must be text, not ${kind(value)}`);
    if (value.trim() === '') throw new Error(`${name}: ${key} is empty`);
    if (value.length > MAX_LENGTH[key]) {
      throw new Error(`${name}: ${key} is longer than ${MAX_LENGTH[key]} characters`);
    }
    return value;
  };

  const { share, children = [] } = source;
  if (share !== undefined && (typeof share !== 'number' || share < 0 || share > 1)) {
    const got = typeof share === 'number' ? share : kind(share);
    throw new Error(`${name}: share must be a number from 0 to 1, not ${got}`);
  }
  if (!Array.isArray(children)) throw new Error(`${name}: children must be a list of cards, not ${kind(children)}`);

  // They would not show there, because the inner cards take the space.
  for (const field of ['measures', 'source']) {
    if (children.length > 0 && source[field] !== undefined) {
      throw new Error(`${name}: ${field} only works on a card without children`);
    }
  }

  const scored = readScored(source, name, topic);

  const card: Card = {
    id,
    title: text('title'),
    summary: text('summary'),
    detail: text('detail'),
    // Checked by `readLinks`.
    ...(typeof source.key === 'string' ? { key: source.key } : {}),
    ...(source.label === undefined ? {} : { label: text('label') }),
    ...(share === undefined ? {} : { share }),
    ...readExtras(source, name),
    ...scored,
    links: [],
    backlinks: [],
    reasons: {},
    sorts: {},
    ...readLinkSorts(source, name, topic === undefined),
    children: children.map((child, index) => readCard(child, `${id}.${index}`, wanted, topic ?? scored)),
  };
  wanted.push(readLinks(source, card));
  return card;
}
