import type { Shape } from '../layout/layout';

/** A spot to be in: the card in focus, and how many levels deep the view is. */
export interface Place {
  id: string;
  level: number;
}

/**
 * Knows where the person is heading: how deep, and which card has the focus at each level.
 * It holds targets only; the motion part decides how to get there.
 */
export class Navigator {
  /** Where the fingers are, in levels. */
  private raw = 0;
  private readonly focus = new Map<string, number>();

  constructor(private readonly root: Shape) {}

  focusOf(id: string): number | undefined {
    return this.focus.get(id);
  }

  /** The cards from the topic down to the current level. */
  path(): Shape[] {
    const path = [this.root];
    for (let level = 0; level < Math.round(this.raw); level++) {
      const next = this.focusedChild(path[level]);
      if (!next) break;
      path.push(next);
    }
    return path;
  }

  /** The card whose children can be chosen right now. */
  current(): Shape {
    return this.path().at(-1) ?? this.root;
  }

  /** Where you are now: the chosen card, or the card around them if none is chosen. */
  place(): Place {
    const path = this.path();
    const card = path.at(-1) ?? this.root;
    return { id: (this.focusedChild(card) ?? card).id, level: path.length - 1 };
  }

  /** Points every level at the card in `place`, and heads for its depth. */
  goTo({ id, level }: Place): void {
    const path = this.pathTo(id);
    path.slice(1).forEach((card, index) => {
      const parent = path[index];
      if (parent) this.focus.set(parent.id, parent.children.indexOf(card));
    });
    // Seen from inside, a card is only in focus itself while none of its children is.
    if (level === path.length - 1) this.focus.delete(id);
    this.raw = level;
  }

  zoomTo(level: number): void {
    this.raw = level;
  }

  /** The cards from the topic down to the one with this id. */
  pathTo(id: string, from = this.root): Shape[] {
    if (from.id === id) return [from];
    for (const child of from.children) {
      const rest = this.pathTo(id, child);
      if (rest.length > 0) return [from, ...rest];
    }
    return [];
  }

  focusChild(index: number): void {
    const card = this.current();
    if (index >= 0 && index < card.children.length) this.focus.set(card.id, index);
  }

  /** Forgets which cards had the focus further in, on an earlier visit. Where you are now stays. */
  forgetDeeper(): void {
    const here = new Set(this.path().map(({ id }) => id));
    for (const id of this.focus.keys()) if (!here.has(id)) this.focus.delete(id);
  }

  /** Heads for the zoom that is on screen now, so what comes next adds to what the person sees. */
  holdAt(zoom: number, pull: number): void {
    const level = Math.floor(zoom);
    // `target` only rises within a level, so halving the range finds the spot that gives this zoom.
    let [low, high] = [level, level + 1];
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      this.raw = middle;
      if (this.target(pull) < zoom) low = middle;
      else high = middle;
    }
    this.raw = Math.max(0, zoom === level ? level : high);
  }

  /**
   * Heads for what is on screen now, also halfway between two views: the cards that have the most
   * room, at this zoom. `room` says how a card shares its space between its children, adding up to 1.
   */
  stayAt(zoom: number, pull: number, room: (id: string) => readonly number[]): void {
    let card = this.root;
    let depth = 0;
    for (;;) {
      const shares = room(card.id);
      const most = Math.max(...shares);
      const child = card.children[shares.indexOf(most)];
      // Around the view the zoom needs a card to be in. Inside it, one is chosen or none is.
      if (!child || (depth >= zoom - 0.01 && most <= 0.5)) break;
      card = child;
      depth++;
    }
    this.goTo({ id: card.id, level: depth });
    this.holdAt(Math.min(depth, Math.max(0, zoom)), pull);
  }

  /** Arrow keys: move to the next or previous card. */
  moveFocus(by: number): void {
    const card = this.current();
    const now = this.focus.get(card.id);
    const next = now === undefined ? (by > 0 ? 0 : card.children.length - 1) : now + by;
    this.focusChild(Math.min(card.children.length - 1, Math.max(0, next)));
  }

  /** Pinching. `choose` says which child is under the pointer if none has the focus yet. */
  zoomBy(levels: number, choose: (card: Shape) => number): void {
    const wanted = Math.max(0, this.raw + levels);
    let card = this.root;
    for (let level = 0; level < wanted; level++) {
      if (card.children.length === 0) {
        this.raw = level;
        return;
      }
      if (!this.focus.has(card.id)) this.focus.set(card.id, choose(card));
      card = this.focusedChild(card) ?? card;
    }
    this.raw = wanted;
  }

  /**
   * Come to rest on a clear level: the nearest one after letting go of a pinch, or with a
   * `direction` (above 0 is in, below 0 is out) the next one that way.
   */
  settle(direction = 0): void {
    if (direction === 0) this.raw = Math.round(this.raw);
    // The small margin keeps rounding errors in many added steps from counting as a level.
    else this.raw = direction > 0 ? Math.ceil(this.raw - 0.01) : Math.floor(this.raw + 0.01);
  }

  /**
   * The zoom to glide to. With pull, levels attract: movement slows near a clear level and is
   * quicker in between, so a card seems to draw you in.
   */
  target(pull: number): number {
    const level = Math.floor(this.raw);
    const part = this.raw - level;
    const eased = part * part * (3 - 2 * part);
    return level + part + (eased - part) * pull;
  }

  private focusedChild(card: Shape | undefined): Shape | undefined {
    return card?.children[this.focus.get(card.id) ?? -1];
  }
}
