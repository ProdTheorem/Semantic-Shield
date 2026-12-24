import type { TourStep } from '../navigation/tour';
import { make } from './make';

/** How long to wait before looking again whether the cards have come far enough for the next step. */
const LOOK_AGAIN = 100;

export interface Tour {
  /** What is being said right now. Undefined while no tour is running. */
  readonly caption: string | undefined;
}

interface TourHooks {
  /** Sets off for the place of a step. */
  go: (step: TourStep) => void;
  /** Whether the cards are still on their way along a link. */
  travelling: () => boolean;
  /** The visitor took over, perhaps while the cards were moving. */
  stopped: () => void;
  /** The tour came to its end by itself. */
  finished: () => void;
}

/**
 * The button that starts the guided tour, the caption, and everything that stops it. Listens before
 * the rest of the page does, so whatever stops the tour then does its usual job from there.
 */
export function buildTour(
  button: HTMLElement,
  caption: HTMLElement,
  stage: HTMLElement,
  steps: readonly TourStep[],
  hooks: TourHooks,
): Tour {
  let at = -1;
  let timer = 0;
  /** Whether the last press stopped a tour, so the click that follows it does nothing more. */
  let pressStopped = false;

  const show = (): void => {
    const step = steps[at];
    document.body.toggleAttribute('data-touring', step !== undefined);
    button.textContent = step ? 'Stop' : 'Tour';
    // A new element each time, so every caption fades in.
    caption.replaceChildren(...(step ? [make('tour-text', step.caption)] : []));
    // In a window too short for the whole page it would be out of sight.
    if (step) caption.scrollIntoView({ block: 'nearest' });
  };
  const next = (): void => {
    if (steps[at] && (hooks.travelling() || document.hidden)) {
      timer = window.setTimeout(next, LOOK_AGAIN);
      return;
    }
    at++;
    const step = steps[at];
    if (!step) at = -1;
    show();
    if (!step) return hooks.finished();
    timer = window.setTimeout(next, step.lasts);
    hooks.go(step);
  };
  const stop = (): boolean => {
    if (at < 0) return false;
    clearTimeout(timer);
    at = -1;
    show();
    hooks.stopped();
    return true;
  };

  const listen = (type: string, listener: (event: Event) => void): void =>
    window.addEventListener(type, listener, { capture: true, passive: type === 'wheel' });
  listen('wheel', stop);
  // Safari's own pinch, where it belongs to the page and not to the cards.
  listen('gesturestart', stop);
  listen('pointerdown', (event) => {
    // The last caption hands over, so a click on a card then already counts.
    const handingOver = at === steps.length - 1 && event.target !== button;
    pressStopped = stop() && !handingOver;
  });
  listen('keydown', (event) => {
    const { key, repeat } = event as KeyboardEvent;
    const onButton = event.target === button;
    // Holding Enter on the button would start and stop it over and over.
    if (onButton && repeat) event.preventDefault();
    else pressStopped = stop() && (onButton || key === 'Escape');
    if (pressStopped && key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
    }
  });
  listen('click', (event) => {
    // The cards were moving under the pointer, so a press on them was not a choice for one of them.
    if (pressStopped && event.target instanceof Node && (stage.contains(event.target) || button.contains(event.target))) {
      event.stopPropagation();
    }
    pressStopped = false;
  });
  button.addEventListener('click', () => {
    // Without a press before it when a screen reader clicks.
    if (!stop()) next();
  });
  button.hidden = steps.length === 0;

  return {
    get caption() {
      return steps[at]?.caption;
    },
  };
}
