import type { Page } from '@playwright/test';

interface RawCard {
  key: string;
  title: string;
  label: string;
  kind: string;
  share: number;
  summary: string;
  detail: string;
  source?: string;
  measures?: { name: string; value: number; label: string }[];
  links?: string[];
  children: RawCard[];
}

/** As many as in the longest list of the topic about this code. */
const PER_LIST = 7;
const KINDS = ['moment', 'step', 'idea', 'item', 'person', 'scene', 'number', 'folder', 'file', 'function'];

/**
 * The link the measurement follows: from the second card of the first list to a card in a later list,
 * as far on as the topic goes. The start is reached with Down, Enter, Down, Down.
 */
export function followed(count: number): { from: number; to: number } {
  if (count < 16) throw new Error('A topic needs 16 cards to have a link between two lists');
  return { from: 9, to: Math.min(37, count - 1) };
}

/**
 * A topic of exactly `count` cards, the same every time: lists of 7, filled level by level. Every card
 * has an icon and a share, every third one has links, and every card without inner cards has three
 * measured lines and a source.
 */
export function manyCards(count: number): RawCard {
  const cards = Array.from({ length: count }, (_, i): RawCard => ({
    key: `c${i}`,
    title: `Card number ${i}`,
    label: `${i} ms`,
    kind: KINDS[i % KINDS.length] ?? 'item',
    share: ((i * 37) % 100) / 100,
    summary: `A line of ordinary length about card number ${i}.`,
    detail: `Two sentences, about as long as those in the real topics. They say nothing, but they take up space in card ${i}.`,
    children: [],
  }));
  cards.forEach((card, i) => {
    if (i > 0) cards[Math.floor((i - 1) / PER_LIST)]?.children.push(card);
    if (i % 3 !== 0) return;
    // Large steps, so most links lead to another part of the topic.
    const targets = [i * 7 + 11, i * 13 + 29].map((n) => n % count).filter((n) => n !== i);
    card.links = [...new Set(targets)].map((n) => `c${n}`);
  });
  for (const [i, card] of cards.entries()) {
    if (card.children.length > 0) continue;
    card.source = 'Made up for this measurement';
    card.measures = [1, 2, 3].map((n) => ({ name: `Line ${n}`, value: ((i * n * 17) % 100) / 100, label: `${n} ms` }));
  }
  const { from, to } = followed(count);
  const start = cards[from];
  if (start) start.links = [`c${to}`];
  return cards[0] as RawCard;
}

/** Opens the built app with `topic` in place of "One second", so it never has to be a file in content/. */
export async function openTopic(page: Page, topic: RawCard, view: 'galaxy' | 'list'): Promise<void> {
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    // The build holds the file's text right there, as a template string.
    const place = /"\.\.\/content\/one-second\.json":\s*`(?:\\[\s\S]|[^`\\])*`/;
    const script = await response.text();
    if (!place.test(script)) throw new Error('The built script has no place for the topic');
    const entry = `"../content/one-second.json": ${JSON.stringify(JSON.stringify(topic))}`;
    await route.fulfill({ response, body: script.replace(place, () => entry) });
  });
  await page.goto(`/?view=${view}`);
}
