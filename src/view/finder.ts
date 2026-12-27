import type { Card } from '../content/content';
import { findCards } from '../content/find';
import { icon } from './extras';
import { make } from './make';

/** What belongs to the field while it is open, and must not reach the cards behind it. */
const KEPT_EVENTS = ['keydown', 'wheel', 'gesturestart', 'gesturechange', 'gestureend'];

const countOf = (card: Card): number => card.children.reduce((sum, child) => sum + 1 + countOf(child), 0);

/** Finds a card by its title. It opens with its button, or when someone just starts to type. */
export function buildFinder(button: HTMLElement, root: Card, choose: (id: string) => void): void {
  const dialog = document.createElement('dialog');
  dialog.id = 'finder';
  dialog.ariaLabel = 'Find a title';
  const field = document.createElement('input');
  Object.assign(field, { type: 'text', placeholder: 'Find a title', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaLabel: 'Find a title', ariaExpanded: 'false', ariaAutoComplete: 'list' });
  field.setAttribute('aria-controls', 'found');
  const list = make('found');
  Object.assign(list, { id: 'found', role: 'listbox', ariaLabel: 'Titles' });
  const said = make('found-none');
  said.role = 'status';
  dialog.append(field, list, said);
  document.body.append(dialog);

  let found: Card[] = [];
  let at = 0;
  const mark = (index: number): void => {
    at = index;
    [...list.children].forEach((row, i) => (row.ariaSelected = String(i === at)));
    if (found.length > 0) field.setAttribute('aria-activedescendant', `found-${at}`);
    else field.removeAttribute('aria-activedescendant');
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  const pick = (index: number): void => {
    const card = found[index];
    if (!card) return;
    dialog.close();
    choose(card.id);
  };
  const look = (): void => {
    const typed = field.value.trim();
    found = findCards(root, typed);
    list.replaceChildren(
      ...found.map((card, index) => {
        const row = make('found-row');
        Object.assign(row, { id: `found-${index}`, role: 'option' });
        if (card.kind) {
          row.dataset.kind = card.kind;
          row.append(icon(card.kind));
        }
        row.append(make('found-title', card.title), make('found-label', card.label), make('found-summary', card.summary));
        // Not the pointer resting there when the list comes up, only one that moves.
        row.addEventListener('pointermove', () => at !== index && mark(index));
        row.addEventListener('click', () => pick(index));
        return row;
      }),
    );
    field.ariaExpanded = String(found.length > 0);
    said.textContent = typed !== '' && found.length === 0 ? `“${typed}” is not here yet. There are ${countOf(root)} titles so far.` : '';
    mark(0);
  };
  field.addEventListener('input', look);

  const open = (): void => {
    if (document.querySelector('dialog[open]')) return;
    field.value = '';
    look();
    dialog.showModal();
    field.focus();
  };
  button.addEventListener('click', open);
  // Afterwards the arrow keys belong to the cards again, and not to the button.
  dialog.addEventListener('close', () => (document.activeElement as HTMLElement | null)?.blur());
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());

  dialog.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') pick(at);
    else if (event.key === 'ArrowDown' && found.length > 0) mark((at + 1) % found.length);
    else if (event.key === 'ArrowUp' && found.length > 0) mark((at + found.length - 1) % found.length);
    else return;
    event.preventDefault();
  });
  for (const type of KEPT_EVENTS) dialog.addEventListener(type, (event) => event.stopPropagation());

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || !/^[\p{L}\p{N}]$/u.test(event.key)) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    // The letter itself lands in the field, because the focus is there before the browser writes it.
    open();
  });
}
