import type { Card } from '../content/content';
import type { Box } from '../layout/layout';
import { make } from './make';

/** Middle of a title, from the top of its card, less half the height of a number. */
const TITLE = 10;
/** A card lower than this has no room for a title, nor for a number that does not touch the next one. */
const LOWEST = 26;

interface Mark {
  id: string;
  element: HTMLElement;
  list: string;
}

/** The scale beside the cards: one numbered mark for each card in the list you are in. */
export class Scale {
  private readonly marks: Mark[] = [];
  private readonly listOf = new Map<string, string>();

  constructor(host: HTMLElement, root: Card) {
    const scale = make('');
    scale.id = 'scale';
    scale.ariaHidden = 'true';
    const add = (card: Card): void =>
      card.children.forEach((child, index) => {
        const element = make('scale-mark', String(index + 1));
        scale.append(element);
        this.marks.push({ id: child.id, element, list: card.id });
        this.listOf.set(child.id, card.id);
        add(child);
      });
    add(root);
    host.prepend(scale);
  }

  draw(boxes: ReadonlyMap<string, Box>, visible: ReadonlySet<string>, focusId: string): void {
    // Inside a card the list is what it holds, as soon as that shows. Until then it is the list around it.
    const inside = this.marks.some(({ id, list }) => list === focusId && visible.has(id));
    const current = inside ? focusId : this.listOf.get(focusId);
    for (const { id, element, list } of this.marks) {
      const box = boxes.get(id);
      const shown = String(list === current && visible.has(id) && box !== undefined && box.height >= LOWEST);
      const focus = String(id === focusId);
      const { dataset, style } = element;
      if (dataset.shown !== shown) dataset.shown = shown;
      if (dataset.focus !== focus) dataset.focus = focus;
      if (shown === 'true') style.transform = `translateY(${(box?.y ?? 0) + TITLE}px)`;
    }
  }
}
