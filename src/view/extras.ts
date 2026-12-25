import type { Card } from '../content/content';
import type { Kind } from '../content/extras';
import { make } from './make';

/** Drawn for this project on a 16 x 16 grid. */
const ICONS: Record<Kind, string> = {
  moment: 'M8 2a6 6 0 1 0 0 12a6 6 0 0 0 0-12M8 5v3l2 2',
  step: 'M2.5 13V10H6V7h3.5V4H13',
  idea: 'M8 2.5L13.5 8L8 13.5L2.5 8Z',
  item: 'M3 5.5L8 3l5 2.5v5L8 13l-5-2.5ZM3 5.5L8 8l5-2.5M8 8v5',
  person: 'M8 2.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M3 13.5c0-5 10-5 10 0',
  scene: 'M2.5 4h11v8h-11ZM5 4v8M11 4v8',
  movie: 'M2.5 3.5h11v9h-11ZM6.5 6v4L10 8Z',
  book: 'M8 4.5C6.5 3 4.5 3 2.5 3.5v9c2-.5 4-.5 5.5 1c1.5-1.5 3.5-1.5 5.5-1v-9C11.5 3 9.5 3 8 4.5v9',
  number: 'M3 13V9M6.5 13V5M10 13V7M13 13V3',
  folder: 'M2.5 12.5v-9h4l1.5 2h5.5v7Z',
  file: 'M4 2.5h5l3 3v8H4ZM9 2.5v3h3',
  function: 'M6 3C3.5 3 5.5 8 3 8c2.5 0 .5 5 3 5M10 3c2.5 0 .5 5 3 5c-2.5 0-.5 5-3 5',
};
const SVG = 'http://www.w3.org/2000/svg';

export function icon(kind: Kind): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'card-icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', kind);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[kind]);
  svg.append(path);
  return svg;
}

/**
 * What the tiny chart in a closed card shows: its measured lines, or else how its inner cards compare.
 * An inner card without a number stays undefined, so it never looks like a zero.
 */
export function sparkValues({ measures, children }: Pick<Card, 'measures' | 'children'>): (number | undefined)[] {
  const values = measures ? measures.map(({ value }) => value) : children.map(({ share }) => share);
  const known = values.filter((value) => value !== undefined);
  const most = Math.max(...known);
  // One bar has nothing to be compared with.
  if (known.length < 2 || most <= 0) return [];
  return values.map((value) => (value === undefined ? undefined : value / most));
}

export function spark(card: Card): HTMLElement | undefined {
  const values = sparkValues(card);
  if (values.length === 0) return undefined;
  const chart = make('card-spark');
  chart.ariaHidden = 'true';
  for (const value of values) {
    const bar = make('card-spark-bar');
    if (value === undefined) bar.dataset.missing = 'true';
    else bar.style.setProperty('--value', value.toFixed(3));
    chart.append(bar);
  }
  return chart;
}

/** How many links lead out of a card and into it, each in a column of its own. */
export function linkCounts({ links, backlinks }: Card): HTMLElement[] {
  const counts: HTMLElement[] = [];
  // An arrow is read out as "rightwards arrow", or not at all, so a screen reader gets words.
  const add = (text: string, words: string): HTMLElement => {
    const count = make('card-links');
    const arrow = document.createElement('span');
    arrow.textContent = text;
    arrow.ariaHidden = 'true';
    count.append(arrow);
    count.role = 'img';
    count.ariaLabel = words;
    counts.push(count);
    return count;
  };
  if (links.length > 0) add(`→${links.length}`, `links to ${links.length}`);
  if (backlinks.length > 0) add(`←${backlinks.length}`, `linked from ${backlinks.length}`).dataset.back = 'true';
  return counts;
}

const SPARK_STEP = 6;

/**
 * The columns of the top line, for all cards of one list, so that they line up. Only what at least one
 * of them has gets a column.
 */
export function headColumns(list: readonly Card[]): string {
  const bars = Math.max(0, ...list.map((card) => sparkValues(card).length));
  const letters = Math.max(0, ...list.map(({ label = '' }) => label.length));
  return [
    list.some(({ kind }) => kind) && '[icon] 16px',
    '[title] minmax(0, 1fr)',
    bars > 0 && `[spark] ${bars * SPARK_STEP - 2}px`,
    list.some(({ links }) => links.length > 0) && '[out] 2ch',
    list.some(({ backlinks }) => backlinks.length > 0) && '[in] 3ch',
    // The 12 px keep the counts of links from reading as part of the label.
    `[label] calc(${letters}ch + 12px)`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** The large measure. In "0.3 s" the number is large and its unit small; "lub" has no number and stays whole. */
export function figure(label = ''): HTMLElement {
  const space = label.indexOf(' ');
  if (space < 0 || !/\d/.test(label.slice(0, space))) return make('card-figure', label);
  const element = make('card-figure', label.slice(0, space));
  const unit = document.createElement('span');
  unit.className = 'card-unit';
  unit.textContent = label.slice(space);
  element.append(unit);
  return element;
}

/** The measured lines and the source, for an open card without inner cards. */
export function facts({ measures = [], source }: Card): HTMLElement {
  const block = make('card-facts');
  for (const { name, value, label } of measures) {
    const bar = make('card-measure-bar');
    bar.style.setProperty('--value', String(value));
    const row = make('card-measure');
    row.append(make('card-measure-name', name), bar, make('card-measure-label', label));
    block.append(row);
  }
  if (source !== undefined) block.append(make('card-source', `Source: ${source}`));
  return block;
}

/** Lines of text and bars the facts take up, or 0 when there are none to show. */
export const factRows = ({ measures = [], source, children }: Card): number =>
  children.length > 0 ? 0 : measures.length + Number(source !== undefined);
