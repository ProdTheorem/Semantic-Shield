export interface Feel {
  /** How quickly cards follow you. */
  speed: number;
  /** How strongly a nearby level draws you in. */
  pull: number;
  /** How far the card in focus opens before you zoom. */
  openness: number;
  /** How much zoom one pinch gives. */
  pinch: number;
}

export const DEFAULT_FEEL: Feel = { speed: 18, pull: 0.7, openness: 0.75, pinch: 1.2 };

const SLIDERS: { key: keyof Feel; name: string; min: number; max: number; ends: [string, string] }[] = [
  { key: 'speed', name: 'Speed', min: 6, max: 44, ends: ['soft', 'quick'] },
  { key: 'pull', name: 'Pull', min: 0, max: 1, ends: ['free', 'strong'] },
  { key: 'openness', name: 'Openness', min: 0, max: 1, ends: ['even', 'open'] },
  { key: 'pinch', name: 'Pinch', min: 0.3, max: 2.5, ends: ['fine', 'fast'] },
];

// Raise the number when the defaults change, so older saved settings do not hide them.
const STORAGE_KEY = 'semantic-shield.feel.3';

export function loadFeel(): Feel {
  const feel = { ...DEFAULT_FEEL };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    for (const { key, min, max } of SLIDERS) {
      const value = saved[key];
      if (typeof value === 'number' && value >= min && value <= max) feel[key] = value;
    }
  } catch {
    // Unreadable settings are ignored, and the defaults are used.
  }
  return feel;
}

/** A full or blocked storage, which own topics can fill, must not stop the sliders. */
function keep(change: () => void): void {
  try {
    change();
  } catch {
    // Without storage the settings last until the page is closed.
  }
}

/** Builds the sliders. They change `feel` directly and report each change. */
export function buildControls(host: HTMLElement, feel: Feel, changed: () => void): void {
  const inputs = SLIDERS.map(({ key, name, min, max, ends }) => {
    const label = document.createElement('label');
    const title = document.createElement('span');
    title.textContent = name;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step: (max - min) / 100, value: feel[key] });
    const scale = document.createElement('small');
    scale.textContent = `${ends[0]} – ${ends[1]}`;
    label.append(title, input, scale);
    host.append(label);
    input.addEventListener('input', () => {
      feel[key] = input.valueAsNumber;
      keep(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(feel)));
      changed();
    });
    return { key, input };
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset';
  reset.addEventListener('click', () => {
    Object.assign(feel, DEFAULT_FEEL);
    keep(() => localStorage.removeItem(STORAGE_KEY));
    for (const { key, input } of inputs) input.value = String(feel[key]);
    changed();
  });
  host.append(reset);
}
