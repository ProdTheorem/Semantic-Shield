export interface Crumb {
  id: string;
  title: string;
}

/** Shows the cards you are inside. Every card but the last can be clicked to go back out to it. */
export function buildTrail(host: HTMLElement, goTo: (level: number) => void): (path: readonly Crumb[]) => void {
  let shown: readonly Crumb[] = [];
  let crumbs: HTMLElement[] = [];
  return (path) => {
    if (path.map(({ id }) => id).join() === shown.map(({ id }) => id).join()) return;
    const held = shown[crumbs.findIndex((crumb) => crumb === document.activeElement)]?.id;
    shown = path;
    crumbs = path.map(({ title }, level) => {
      const last = level === path.length - 1;
      const crumb = document.createElement(last ? 'span' : 'button');
      crumb.textContent = title;
      if (last) {
        crumb.ariaCurrent = 'location';
        // Not a stop for Tab, but a place the keyboard can be left at.
        crumb.tabIndex = -1;
      } else {
        // The name may be cut short on screen.
        crumb.title = title;
        crumb.addEventListener('click', () => goTo(level));
      }
      return crumb;
    });
    host.replaceChildren(
      ...crumbs.flatMap((crumb, level) => {
        if (level === crumbs.length - 1) return [crumb];
        const between = document.createElement('span');
        between.className = 'between';
        between.textContent = '  /  ';
        return [crumb, between];
      }),
    );
    if (held === undefined) return;
    // The keyboard stays on the card it was on, or on the one you are in now if that one is gone.
    const kept = path.findIndex(({ id }) => id === held);
    crumbs.at(kept)?.focus({ preventScroll: true });
  };
}
