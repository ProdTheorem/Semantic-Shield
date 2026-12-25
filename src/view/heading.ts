import type { Card } from '../content/content';
import { make } from './make';

const EDGE = 20;

export interface Heading {
  /** Puts it in the corner, and returns how many pixels it needs at the top. */
  fit(field: { x: number; width: number }): number;
  /** From 0, not there, to 1. */
  show(strength: number): void;
}

/** The title and summary of the topic in the corner of the galaxy, where the topic's own card has no text. */
export function buildHeading(host: HTMLElement, { title, label, summary }: Card): Heading {
  const element = make('heading');
  element.id = 'heading';
  const name = document.createElement('h1');
  name.textContent = title;
  if (label !== undefined) {
    const measure = document.createElement('span');
    measure.textContent = label;
    name.append(' ', measure);
  }
  const text = document.createElement('p');
  text.textContent = summary;
  element.append(name, text);
  host.prepend(element);
  let shown = -1;
  return {
    fit({ x, width }) {
      element.style.left = `${x + EDGE}px`;
      element.style.width = `${width - 2 * EDGE}px`;
      return element.offsetHeight;
    },
    show(strength) {
      if (strength === shown) return;
      shown = strength;
      element.style.opacity = String(strength);
      element.style.visibility = strength > 0 ? 'visible' : 'hidden';
    },
  };
}
