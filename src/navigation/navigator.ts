import type { Shape } from '../layout/layout';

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

  focusChild(index: number): void {
    const card = this.current();
    if (index >= 0 && index < card.children.length) this.focus.set(card.id, index);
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

  /** Letting go: come to rest on the nearest clear level. */
  settle(): void {
    this.raw = Math.round(this.raw);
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
