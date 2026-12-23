/** The colours themselves live in style.css, under the same names. The first one is the default. */
const PALETTES = ['amber', 'infrared', 'bone'] as const;
type Palette = (typeof PALETTES)[number];

const STORAGE_KEY = 'semantic-shield.palette';

function loadPalette(): Palette {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return PALETTES.find((name) => name === saved) ?? PALETTES[0];
  } catch {
    return PALETTES[0];
  }
}

/** Applies the remembered palette and builds one swatch per palette to switch between them. */
export function buildPalettePicker(host: HTMLElement): void {
  const current = loadPalette();
  document.documentElement.dataset.palette = current;
  for (const name of PALETTES) {
    const swatch = document.createElement('input');
    const title = name.charAt(0).toUpperCase() + name.slice(1);
    Object.assign(swatch, { type: 'radio', name: 'palette', value: name, title, checked: name === current });
    swatch.ariaLabel = title;
    // The swatch wears its own palette, so its colours are not written down twice.
    swatch.dataset.palette = name;
    swatch.addEventListener('change', () => {
      document.documentElement.dataset.palette = name;
      try {
        localStorage.setItem(STORAGE_KEY, name);
      } catch {
        // Without storage the choice lasts until the page is closed.
      }
    });
    // After a mouse click the arrow keys should go back to moving between cards.
    swatch.addEventListener('click', (event) => {
      if (event.detail > 0) swatch.blur();
    });
    host.append(swatch);
  }
}
