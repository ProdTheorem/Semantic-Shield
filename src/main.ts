import { loadContent } from './content/content';
import { watchCtrlKey } from './input/ctrl-key';
import { translateSafariPinch } from './input/safari-pinch';
import { computeLayout, heightForInner, type Box, type Shape } from './layout/layout';
import { spring, step, type Spring } from './motion/spring';
import { Journey } from './navigation/journey';
import { Navigator } from './navigation/navigator';
import { buildControls, loadFeel } from './view/controls';
import { DebugOverlay } from './view/debug';
import { LinkLayer } from './view/links';
import { buildPalettePicker } from './view/palette';
import { Stage } from './view/stage';
import { buildTrail } from './view/trail';
import './view/style.css';

const PINCH_PER_LEVEL = 110;
const LARGEST_STEP = 0.25;
const RELEASE_MS = 115;
const REDUCED_MOTION_SPEED = 200;

const byId = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
};

// Every file in content/ becomes a topic, named after the file.
const files = import.meta.glob<unknown>('../content/*.json', { eager: true, import: 'default' });
const topics = new Map(
  Object.entries(files).map(([path, raw]) => [path.replace(/^.*\/|\.json$/g, ''), loadContent(raw)]),
);
const FIRST_TOPIC = 'one-second';
const asked = new URLSearchParams(location.search).get('topic') ?? FIRST_TOPIC;
const topic = topics.has(asked) ? asked : FIRST_TOPIC;
const root = topics.get(topic);
if (!root) throw new Error(`Missing content/${FIRST_TOPIC}.json`);
const host = byId('stage');
const status = byId('status');
const nav = new Navigator(root);
const journey = new Journey(nav);
const stage = new Stage(host, root);
const links = new LinkLayer(byId('links'), host, root, (id) => travel(() => journey.follow(id, reducedMotion.matches)));
const showTrail = buildTrail(byId('trail'), (level) => {
  nav.zoomTo(level);
  journey.interrupt();
  aim();
});
const feel = loadFeel();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const zoom = spring(0);
const attention = new Map<string, Spring[]>();
const prepare = (card: Shape): void => {
  attention.set(card.id, card.children.map(() => spring(1 / card.children.length)));
  card.children.forEach(prepare);
};
prepare(root);

let boxes = new Map<string, Box>();
const debug = new DebugOverlay(byId('debug'), host, stage, zoom, () => boxes);
let size = { width: 0, height: 0 };
let frame = 0;
let lastTime = 0;
let releaseTimer = 0;

const layoutAt = (at: number, read: (s: Spring) => number): Map<string, Box> =>
  computeLayout({
    root,
    ...size,
    zoom: at,
    openness: feel.openness,
    attention: (id) => (attention.get(id) ?? []).map(read),
  });

function aim(): void {
  zoom.target = nav.target(feel.pull);
  for (const [id, springs] of attention) {
    const focus = nav.focusOf(id);
    springs.forEach((s, index) => {
      s.target = focus === undefined ? 1 / springs.length : Number(index === focus);
    });
  }
  const path = nav.path();
  const names = path.map((shape) => titles.get(shape.id) ?? '');
  showTrail(path.map(({ id }, index) => ({ id, title: names[index] ?? '' })));
  const focused = path.at(-1);
  const child = focused?.children[nav.focusOf(focused.id) ?? -1];
  const place = child ? `${names.at(-1)}: ${titles.get(child.id)}` : (names.at(-1) ?? '');
  const announcement = place + links.describe(nav.place().id, journey.returnsTo);
  // On the way along a link nothing is read out, only where it ends.
  if (!journey.current && status.textContent !== announcement) status.textContent = announcement;
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

function tick(now: number): void {
  const elapsed = now - lastTime;
  const dt = Math.min(0.05, Math.max(0, elapsed / 1000));
  lastTime = now;
  const speed = reducedMotion.matches ? REDUCED_MOTION_SPEED : feel.speed;
  let moving = step(zoom, speed, dt);
  for (const springs of attention.values()) {
    for (const s of springs) moving = step(s, speed, dt) || moving;
  }
  draw();
  if (journey.current && journey.advance(distanceLeft())) {
    aim();
    moving = true;
  }
  debug.frame(elapsed, moving);
  frame = moving ? requestAnimationFrame(tick) : 0;
}

function draw(): void {
  boxes = layoutAt(zoom.value, (s) => s.value);
  const { id } = nav.place();
  stage.draw(boxes, id);
  links.draw(boxes, stage.visible(), id, journey.current);
}

/** The most any part still has to move. */
function distanceLeft(): number {
  const all = [zoom, ...[...attention.values()].flat()];
  return Math.max(...all.map((s) => Math.abs(s.target - s.value)));
}

/** Starts a journey along a link and moves. */
function travel(start: () => void): void {
  clearTimeout(releaseTimer);
  start();
  aim();
}

/** The child of `card` at a height on the stage, or the nearest one when `nearest` is set. */
function childAt(card: Shape, y: number, from: Map<string, Box>, nearest: boolean): number {
  let best = -1;
  let bestDistance = Infinity;
  card.children.forEach((child, index) => {
    const box = from.get(child.id);
    if (!box) return;
    const distance = Math.max(box.y - y, y - (box.y + box.height), 0);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return nearest || bestDistance === 0 ? best : -1;
}

const stageY = (event: MouseEvent): number => event.clientY - host.getBoundingClientRect().top;

function zoomBy(levels: number, y: number): void {
  nav.zoomBy(levels, (card) => {
    const depth = card.id.split('.').length - 1;
    return childAt(card, y, layoutAt(depth, (s) => s.target), true);
  });
  journey.interrupt();
  aim();
}

const titles = new Map<string, string>();
const collect = (card: typeof root): void => {
  titles.set(card.id, card.title);
  card.children.forEach(collect);
};
collect(root);

// In a short window the page scrolls, so the cards inside a card always have room for their titles.
const mostInner = (card: Shape): number => Math.max(card.children.length, ...card.children.map(mostInner));
host.style.minHeight = `${heightForInner(mostInner(root)) + 12}px`;

function measure(): void {
  size = { width: host.clientWidth, height: host.clientHeight };
  draw();
  debug.redraw();
}

// Measure before listening, so the very first pointer movement already finds a card.
measure();
new ResizeObserver(measure).observe(host);

host.addEventListener('pointermove', (event) => {
  // Cards passing under the pointer during a journey were not chosen by it.
  if (journey.current) return;
  nav.focusChild(childAt(nav.current(), stageY(event), boxes, false));
  aim();
});

// Clicking a link leaves the pointer beside the cards, so a pinch works there too.
// Everywhere else it belongs to the browser, so the page can still be magnified.
const onCards = (x: number, y: number): boolean => links.covers(x, y);
translateSafariPinch(document.body, onCards);
const ctrlHeld = watchCtrlKey();
document.body.addEventListener(
  'wheel',
  (event) => {
    // Chrome, Edge and Firefox report a trackpad pinch as a wheel event with Ctrl held.
    if (!event.ctrlKey || !onCards(event.clientX, event.clientY)) return;
    event.preventDefault();
    const levels = (-event.deltaY / PINCH_PER_LEVEL) * feel.pinch;
    const scrolling = ctrlHeld();
    zoomBy(Math.max(-LARGEST_STEP, Math.min(LARGEST_STEP, levels)), stageY(event));
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => {
      // A step of real scrolling is meant, however small. A small pinch falls back.
      if (feel.pull > 0) nav.settle(scrolling ? levels : 0);
      aim();
    }, RELEASE_MS);
  },
  { passive: false },
);

host.addEventListener('click', (event) => {
  nav.settle();
  nav.focusChild(childAt(nav.current(), stageY(event), boxes, true));
  zoomBy(1, stageY(event));
});

window.addEventListener('keydown', (event) => {
  const control = event.target instanceof Element && event.target.closest('input, button, select, summary');
  // A link or a place in the trail only needs Enter for itself; the other keys keep moving between cards.
  if (control && (event.key === 'Enter' || !control.matches('.link, #trail button'))) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const middle = size.height / 2;
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      nav.moveFocus(event.key === 'ArrowDown' ? 1 : -1);
      journey.stop();
      aim();
      break;
    case 'Enter':
    case 'ArrowRight':
      nav.settle();
      zoomBy(1, middle);
      break;
    case 'Escape':
    case 'ArrowLeft':
      nav.settle();
      if (event.key === 'Escape' && journey.returnsTo !== undefined) {
        travel(() => journey.back(reducedMotion.matches));
        break;
      }
      zoomBy(-1, middle);
      break;
    default:
      return;
  }
  event.preventDefault();
});


const picker = byId('topic') as HTMLSelectElement;
for (const [name, card] of topics) picker.add(new Option(card.title, name, false, name === topic));
picker.addEventListener('change', () => location.assign(`?topic=${encodeURIComponent(picker.value)}`));

buildPalettePicker(byId('palette'));
buildControls(byId('controls'), feel, aim);
aim();
