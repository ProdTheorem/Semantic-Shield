/** A card's scores as a radar chart, with the most similar card dashed over it. */
import type { Card } from '../content/content';
import { make } from './make';

const SVG = 'http://www.w3.org/2000/svg';
/** The names of the dimensions need the room left and right of the rings. */
const VIEW = { width: 420, height: 176, x: 210, y: 90, radius: 64 };
const RINGS = [0.25, 0.5, 0.75, 1];

function draw(name: string, attributes: Record<string, string | number>, text?: string): SVGElement {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

/** The point at `far` times the radius on the way to one dimension. The first one is straight up. */
function point(index: number, count: number, far: number): { x: number; y: number; cos: number; sin: number } {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { x: VIEW.x + cos * far * VIEW.radius, y: VIEW.y + sin * far * VIEW.radius, cos, sin };
}

const shape = (className: string, values: readonly number[]): SVGElement =>
  draw('polygon', {
    class: className,
    points: values.map((far, index) => point(index, values.length, far)).map(({ x, y }) => `${x},${y}`).join(' '),
  });

/** Scores as a sentence, for those who cannot see the chart or have no room for it. */
export const inWords = (names: readonly string[], values: readonly number[]): string =>
  names.map((name, index) => `${name} ${Math.round((values[index] ?? 0) * 100)}%`).join(', ');

/** Where the scores come from, in words. Judged scores are never passed off as measured. */
function origin(card: Card, similar: Card | undefined, source: string | undefined): string {
  if (card.scores?.from === 'judged') return 'Our own judgement';
  const measured = source === undefined ? 'Measured' : `Measured · ${source}`;
  return similar?.scores?.from === 'judged' ? `${measured} · dashed: our own judgement` : measured;
}

export function radar(card: Card, names: readonly string[], similar: Card | undefined, source?: string): HTMLElement {
  const values = card.scores?.values ?? [];
  const other = similar?.scores?.values;
  const said = origin(card, similar, source);
  const spoken = [
    `Radar chart. ${card.title}: ${inWords(names, values)}.`,
    ...(similar && other ? [`Most similar, ${similar.title}: ${inWords(names, other)}.`] : []),
    `${said}.`,
  ].join(' ');

  const svg = draw('svg', { viewBox: `0 0 ${VIEW.width} ${VIEW.height}`, role: 'img', 'aria-label': spoken });
  for (const ring of RINGS) svg.append(shape('radar-ring', names.map(() => ring)));
  names.forEach((name, index) => {
    const end = point(index, names.length, 1);
    svg.append(draw('line', { class: 'radar-ring', x1: VIEW.x, y1: VIEW.y, x2: end.x, y2: end.y }));
    const x = end.x + end.cos * 10;
    const y = end.y + end.sin * 10 + (end.sin < -0.5 ? 0 : end.sin > 0.5 ? 9 : 4);
    const anchor = Math.abs(end.cos) < 0.3 ? 'middle' : end.cos > 0 ? 'start' : 'end';
    svg.append(draw('text', { class: 'radar-name', x, y, 'text-anchor': anchor }, name));
  });
  svg.append(shape('radar-shape', values));
  if (other) svg.append(shape('radar-similar', other));

  const chart = make('card-radar');
  const caption = make('radar-caption');
  // The accessible name of the chart already says all of this.
  caption.ariaHidden = 'true';
  if (similar) caption.append(make('radar-like', `Dashed, most similar: ${similar.title}`));
  caption.append(make('radar-from', said));
  chart.append(svg, caption);
  return chart;
}
