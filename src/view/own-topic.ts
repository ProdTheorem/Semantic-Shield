import type { Card } from '../content/content';
import { JsonError } from '../content/json';
import { keepTopic, removeTopic } from '../content/own-topics';
import { checkLength, readPasted } from '../content/pasted';
import { askForFix, promptFor } from '../content/prompt';

/** The value of the last entry in the topic menu. No file can have this name. */
export const OWN = '/own';

/** A message can quote what was pasted, which can be very long. */
const LONGEST_MESSAGE = 400;

/** What belongs to the panel while it is open, and must not reach the cards behind it. */
const KEPT_EVENTS = ['keydown', 'wheel', 'gesturestart', 'gesturechange', 'gestureend'];

/** Makes an element. Text goes in as text, never as HTML, wherever it comes from. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  ...inside: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, properties);
  element.append(...inside);
  return element;
}

const button = (textContent: string, click: () => void): HTMLButtonElement => {
  const element = el('button', { type: 'button', textContent });
  element.addEventListener('click', click);
  return element;
};

/** After the panel the focus is on it or on the menu, which would both keep the arrow keys for themselves. */
const releaseKeys = (): void => (document.activeElement as HTMLElement | null)?.blur();

/** Copies text and says so. If the browser refuses, it shows the text to copy by hand. */
function copier() {
  const said = el('p', { className: 'own-said', role: 'status' });
  const byHand = el('textarea', { rows: 5, readOnly: true, hidden: true, ariaLabel: 'Text to copy' });
  const copy = async (text: string, done: string): Promise<void> => {
    byHand.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      said.textContent = done;
    } catch {
      byHand.value = text;
      byHand.hidden = false;
      byHand.select();
      said.textContent = 'This browser did not let the page copy. The text is selected here, so you can copy it yourself.';
    }
  };
  return { said, byHand, copy };
}

/** Adds "Your own…" to the topic menu, and gives the function that opens its panel. */
export function buildOwnTopic(
  picker: HTMLSelectElement,
  shown: string,
  own: ReadonlyMap<string, Card>,
  goTo: (topic: string) => void,
): () => void {
  picker.add(new Option('Your own…', OWN));

  const prompt = copier();
  const report = copier();
  const subject = el('input', { id: 'own-subject', type: 'text', maxLength: 200, autocomplete: 'off', placeholder: 'The history of tea' });
  const paste = el('textarea', { id: 'own-paste', rows: 9, wrap: 'off', spellcheck: false, autocomplete: 'off' });
  const problem = el('p', { id: 'own-problem', role: 'alert' });
  const copyProblem = button('Copy the problem', () => void report.copy(askForFix(problem.textContent), 'Copied. Paste it into the same chat with Claude.'));
  const wrong = el('div', { className: 'own-wrong', hidden: true }, problem, copyProblem, report.said, report.byHand);
  paste.setAttribute('aria-describedby', 'own-problem');

  const ask = el(
    'form',
    {},
    el('h3', {}, '1. Ask Claude for a topic'),
    el('label', { htmlFor: 'own-subject' }, 'What should it be about?'),
    el('div', { className: 'own-row' }, subject, el('button', { type: 'submit' }, 'Copy the prompt')),
    el('p', {}, 'Paste it into a Claude that can search the web. It shows you an outline first. Say OK, and it writes the topic.'),
    prompt.said,
    prompt.byHand,
  );
  ask.addEventListener('submit', (event) => {
    event.preventDefault();
    const about = subject.value.trim();
    if (about === '') {
      prompt.said.textContent = 'Write a subject first.';
      subject.focus();
    } else void prompt.copy(promptFor(about), 'Copied. Now paste it into Claude.');
  });

  const answer = el(
    'section',
    {},
    el('h3', {}, '2. Paste the answer'),
    el('label', { htmlFor: 'own-paste' }, 'The whole answer is fine. You can also drop a .json file anywhere on the page.'),
    paste,
    wrong,
    el('div', { className: 'own-row' }, Object.assign(button('Explore it', explore), { className: 'own-main' })),
  );

  const dialog = el('dialog', { id: 'own-topic', tabIndex: -1 });
  dialog.setAttribute('aria-labelledby', 'own-title');
  dialog.append(
    el('h2', { id: 'own-title' }, 'A topic of your own'),
    el('p', {}, 'It is kept in this browser only. Nothing you write or paste here is sent anywhere.'),
    ask,
    answer,
    ...(own.size > 0 ? [keptTopics()] : []),
    Object.assign(button('Close', shut), { className: 'own-close' }),
  );
  for (const type of KEPT_EVENTS) dialog.addEventListener(type, (event) => event.stopPropagation());
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    shut();
  });
  // For when the browser closes it without asking, which it may do on a second Escape. The event comes
  // late: the panel may be open again by then, and must keep the focus, or Escape never reaches it.
  dialog.addEventListener('close', () => {
    if (!dialog.open) releaseKeys();
  });
  document.body.append(dialog);

  function open(): void {
    picker.value = shown;
    if (dialog.open) return;
    dialog.showModal();
    subject.focus();
  }

  /** The browser says "close" a moment after it closed, and a key pressed in between would be lost. */
  function shut(): void {
    dialog.close();
    releaseKeys();
  }

  function explore(): void {
    showProblem(undefined);
    let name: string;
    try {
      name = keepTopic(readPasted(paste.value));
    } catch (error) {
      showProblem(error as Error);
      return;
    }
    goTo(name);
  }

  function showProblem(error: Error | undefined): void {
    wrong.hidden = !error;
    report.said.textContent = '';
    report.byHand.hidden = true;
    paste.ariaInvalid = String(error !== undefined);
    const message = error?.message ?? '';
    problem.textContent = message.length > LONGEST_MESSAGE ? `${message.slice(0, LONGEST_MESSAGE)}…` : message;
    if (!error) return;
    paste.focus();
    if (error instanceof JsonError && error.line !== undefined) selectLine(error.line);
  }

  /** Shows a line of what was pasted. Long lines do not wrap, so every line is equally high. */
  function selectLine(line: number): void {
    const lines = paste.value.split('\n');
    const start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    paste.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    paste.scrollTop = (line - 3) * parseFloat(getComputedStyle(paste).lineHeight);
    paste.scrollLeft = 0;
  }

  function keptTopics(): HTMLElement {
    const list = el('ul');
    const section = el('section', {}, el('h3', {}, 'In this browser'), list);
    for (const [name, card] of own) {
      const remove = button('Remove', () => {
        if (remove.dataset.sure === undefined) {
          remove.dataset.sure = '';
          label(true);
          return;
        }
        removeTopic(name);
        if (name === shown) {
          // The first topic in the menu is always one of ours.
          goTo(picker.options[0]?.value ?? '');
          return;
        }
        row.remove();
        [...picker.options].find((option) => option.value === name)?.remove();
        if (list.children.length === 0) section.remove();
        dialog.focus();
      });
      const label = (sure: boolean): void => {
        remove.textContent = sure ? 'Remove for good?' : 'Remove';
        remove.ariaLabel = `${remove.textContent} ${card.title}`;
      };
      label(false);
      remove.addEventListener('blur', () => {
        delete remove.dataset.sure;
        label(false);
      });
      const row = el('li', {}, el('span', {}, card.title), remove);
      list.append(row);
    }
    return section;
  }

  listenForFiles(async (file) => {
    open();
    try {
      // Before reading it, as a dropped file can be of any size.
      checkLength(file.size);
      paste.value = await file.text();
    } catch (error) {
      showProblem(error as Error);
      return;
    }
    explore();
  });

  return open;
}

/** Takes a file dropped anywhere on the page, which the browser would otherwise open instead of the page. */
function listenForFiles(take: (file: File) => Promise<void>): void {
  const root = document.documentElement;
  const over = (yes: boolean): void => void root.classList.toggle('file-over', yes);
  window.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    over(true);
  });
  window.addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) over(false);
  });
  window.addEventListener('drop', (event) => {
    over(false);
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (file) void take(file);
  });
}
