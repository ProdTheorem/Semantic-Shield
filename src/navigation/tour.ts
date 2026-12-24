import type { Card } from '../content/content';
import type { Place } from './navigator';

/** One stop of the guided tour. */
export interface TourStep {
  place: Place;
  /** Travel there along a link, instead of going straight. */
  follow?: true;
  caption: string;
  /** From leaving for this place until leaving for the next one, in milliseconds. */
  lasts: number;
}

interface Spot {
  card: Card;
  /** The cards from the topic down to this one. */
  path: Card[];
  depth: number;
}

interface Pick {
  from: Spot;
  to?: Spot;
}

/** Every card inside the topic, in reading order. */
function spotsIn(card: Card, outer: Card[] = []): Spot[] {
  const path = [...outer, card];
  const inner = card.children.flatMap((child) => spotsIn(child, path));
  return outer.length === 0 ? inner : [{ card, path, depth: outer.length }, ...inner];
}

/** How much there is to show on the way into a card. Two levels in shows the idea, more takes too long. */
const worth = ({ card, depth }: Spot): number =>
  (depth === 2 ? 2 : 0) + (card.measures ? 2 : 0) + (card.children.length > 0 ? 1 : 0);

/** A link is worth more when it leads far away, to a card that lies deep and has something to show. */
const worthOfLink = (from: Spot, to: Spot): number =>
  worth(from) + (from.path[1] === to.path[1] ? 0 : 4) + (to.depth > 1 ? 2 : 0) + (to.card.children.length > 0 || to.card.measures ? 1 : 0);

/** The first of the best. */
function best<T>(options: T[], score: (option: T) => number): T | undefined {
  const highest = Math.max(...options.map(score));
  return options.find((option) => score(option) === highest);
}

function pick(root: Card): Pick | undefined {
  const spots = spotsIn(root);
  const linked = spots.flatMap((from) =>
    from.card.links.flatMap((id) => {
      const to = spots.find(({ card }) => card.id === id);
      // A card inside the other is not elsewhere.
      return to && !to.path.includes(from.card) && !from.path.includes(to.card) ? [{ from, to }] : [];
    }),
  );
  const link = best(linked, ({ from, to }) => worthOfLink(from, to));
  if (link) return link;
  const from = best(spots, worth);
  return from && { from };
}

/**
 * Works out a tour from the topic itself: into a card, on to a card inside it, along one link if there
 * is one, and back out. Empty for a topic with nothing inside.
 */
export function planTour(root: Card): TourStep[] {
  const picked = pick(root);
  if (!picked) return [];
  const { from, to } = picked;
  const outermost = from.path[1] ?? from.card;
  const whole: Place = { id: root.id, level: 0 };

  const steps: TourStep[] = [
    { place: whole, caption: `This is ${root.title}: cards inside a card`, lasts: 2800 },
    { place: { id: outermost.id, level: 1 }, caption: 'Moving closer shows more', lasts: 3200 },
  ];
  const inside: Place = { id: from.card.id, level: from.depth };
  if (from.depth > 1) steps.push({ place: inside, caption: 'Closer still, and a card shows everything it has', lasts: 3400 });
  if (to) {
    const { id, title, children } = to.card;
    steps.push(
      { place: inside, caption: `This card links to another: ${title}`, lasts: 2400 },
      { place: { id, level: to.depth - 1 }, follow: true, caption: 'A link takes you there, wherever it is', lasts: 4000 },
    );
    // Arriving in the overview leaves nothing to come back out of, so look inside first.
    if (to.depth === 1 && children.length > 0) {
      steps.push({ place: { id, level: 1 }, caption: `${title} has cards inside it too`, lasts: 2600 });
    }
  }
  steps.push({ place: whole, caption: 'And back out to the whole. Your turn', lasts: 3000 });
  return steps;
}
