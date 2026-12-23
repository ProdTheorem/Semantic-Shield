/**
 * Tells whether the Ctrl key is really held down. Browsers also set `ctrlKey` on the wheel events
 * they make up for a trackpad pinch, so the event alone cannot tell scrolling from pinching.
 */
export function watchCtrlKey(): () => boolean {
  let held = false;
  window.addEventListener('keydown', (event) => (held = event.ctrlKey), { capture: true });
  window.addEventListener('keyup', (event) => (held = event.ctrlKey), { capture: true });
  window.addEventListener('blur', () => (held = false));
  return () => held;
}
