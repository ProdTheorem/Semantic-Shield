/** Safari's own pinch event. `scale` is relative to the start of the pinch, where it is 1. */
interface GestureEvent extends UIEvent {
  readonly scale: number;
  readonly clientX: number;
  readonly clientY: number;
}

/** Safari sends its Ctrl+wheel copy straight after the gesture event, so this is plenty. */
const COPY_MS = 100;

/** The deltaY Chrome reports when a pinch goes from one scale to another. */
export const wheelDelta = (from: number, to: number): number => -100 * Math.log(to / from);

/**
 * Turns Safari's gesture events into the Ctrl+wheel events that other browsers send for a pinch,
 * so every browser shares one code path and one feel.
 *
 * Safari also sends its own Ctrl+wheel after a gesture event, unless that event was cancelled.
 * We cancel it, which also stops the page from zooming, and drop any copy that still arrives.
 * A pinch where `covers` says no is left alone, so Safari magnifies the page as usual.
 */
export function translateSafariPinch(host: HTMLElement, covers: (x: number, y: number) => boolean): void {
  let scale = 1;
  let lastGesture = -Infinity;
  let sending = false;

  const onGesture = (event: Event): void => {
    const gesture = event as GestureEvent;
    if (!covers(gesture.clientX, gesture.clientY)) return;
    gesture.preventDefault();
    lastGesture = performance.now();
    if (gesture.type === 'gesturestart') scale = 1;
    if (!(gesture.scale > 0) || gesture.scale === scale) return;
    const deltaY = wheelDelta(scale, gesture.scale);
    scale = gesture.scale;
    const { clientX, clientY } = gesture;
    sending = true;
    host.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, cancelable: true, clientX, clientY }));
    sending = false;
  };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    host.addEventListener(type, onGesture, { passive: false });
  }

  host.addEventListener(
    'wheel',
    (event) => {
      if (sending || !event.ctrlKey || performance.now() - lastGesture > COPY_MS) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true, passive: false },
  );
}
