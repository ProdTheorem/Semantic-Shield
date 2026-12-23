export interface Crumb {
  id: string;
  title: string;
}

/** Shows the cards you are inside. Every card but the last can be clicked to go back out to it. */
export function buildTrail(host: HTMLElement, goTo: (level: number) => void): (path: readonly Crumb[]) => void {
  let shown = '';
  return (path) => {
    const now = path.map(({ id }) => id).join();
    if (now === shown) return;
    shown = now;
    host.replaceChildren(
      ...path.flatMap(({ title }, level) => {
        const last = level === path.length - 1;
        const crumb = document.createElement(last ? 'span' : 'button');
        crumb.textContent = title;
        if (last) crumb.ariaCurrent = 'location';
        else {
          // The name may be cut short on screen.
          crumb.title = title;
          crumb.addEventListener('click', () => goTo(level));
        }
        if (last) return [crumb];
        const between = document.createElement('span');
        between.className = 'between';
        between.textContent = '  /  ';
        return [crumb, between];
      }),
    );
  };
}
