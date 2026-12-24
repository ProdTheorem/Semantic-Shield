import { chooseTopic, loadTopics } from './content/topics';
import { watchCtrlKey } from './input/ctrl-key';
import { translateSafariPinch } from './input/safari-pinch';
import { computeLayout, heightForInner, type Box, type Shape } from './layout/layout';
import { spring, step, type Spring } from './motion/spring';
import { Journey } from './navigation/journey';
import { Navigator } from './navigation/navigator';
import { planTour } from './navigation/tour';
import { buildControls, loadFeel } from './view/controls';
import { DebugOverlay } from './view/debug';
import { LinkLayer } from './view/links';
import { buildPalettePicker } from './view/palette';
import { showProblems } from './content/problems';
import { Stage } from './view/stage';
import { buildTour } from './view/tour';
import { buildTrail } from './view/trail';
import './view/style.css';

const PINCH_PER_LEVEL = 110;
const LARGEST_STEP = 0.25;
const RELEASE_MS = 115;
const REDUCED_MOTION_SPEED = 200;
/** Slower than by hand, so someone who only watches can follow. */
const TOUR_SPEED = 6;

const byId = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
};

// Every file in content/ becomes a topic, named after the file. The files are loaded as plain text
// and parsed here, so that a broken one is reported instead of stopping the whole app.
const files = import.meta.glob<string>('../content/*.json', { eager: true, query: '?raw', import: 'default' });
const loaded = loadTopics(files);
const { topics, broken } = loaded;
const FIRST_TOPIC = 'one-second';
const chosen = chooseTopic(loaded, new URLSearchParams(location.search).get('topic') ?? FIRST_TOPIC, FIRST_TOPIC);
showProblems(byId('problems'), [...(chosen?.notice ? [chosen.notice] : []), ...broken.map((file) => file.problem)]);
if (!chosen) throw new Error('No file in content/ could be loaded');
const { name: topic, card: root } = chosen;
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

const tour = buildTour(byId('tour'), byId('tour-caption'), host, planTour(root), {
  go: ({ place, follow }) =>
    travel(() => {
      if (follow) journey.follow(place.id, reducedMotion.matches);
      else {
        // The way back belongs to links the visitor followed, not to those of a tour.
        journey.forget();
        nav.goTo(place);
      }
    }),
  travelling: () => journey.current !== undefined,
  stopped: () => {
    // A pinch that stops moving cards adds to what is on screen. On resting cards it starts afresh.
    pinching = distanceLeft() > 0.1;
    journey.forget();
    nav.stayAt(zoom.value, feel.pull, (id) => (attention.get(id) ?? []).map((s) => s.value));
    letGo(0);
    aim();
  },
  finished: aim,
});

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
let pinching = false;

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
  // On the way along a link nothing is read out, only where it ends. A tour speaks for itself.
  const say = tour.caption ?? (journey.current ? undefined : announcement);
  if (say !== undefined && status.textContent !== say) status.textContent = say;
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

function tick(now: number): void {
  const elapsed = now - lastTime;
  const dt = Math.min(0.05, Math.max(0, elapsed / 1000));
  lastTime = now;
  const chosenSpeed = tour.caption === undefined ? feel.speed : Math.min(TOUR_SPEED, feel.speed);
  const speed = reducedMotion.matches ? REDUCED_MOTION_SPEED : chosenSpeed;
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
  showCursor();
}

/** Where the pointer was last seen, from the top of the stage. */
let pointerY: number | undefined;

/** Whether a click there opens a card. Above the first inner card is the text of the card you are in. */
function opensAt(card: Shape, y: number): boolean {
  const start = boxes.get(card.children[0]?.id ?? '');
  return start !== undefined && y >= start.y;
}

/** Also after a move with the keys, when the cards change under a pointer that rests. */
function showCursor(): void {
  host.classList.toggle('no-zoom', pointerY !== undefined && !opensAt(nav.current(), pointerY));
}

/** The most any part still has to move. */
function distanceLeft(): number {
  const all = [zoom, ...[...attention.values()].flat()];
  return Math.max(...all.map((s) => Math.abs(s.target - s.value)));
}

/** Starts a journey along a link and moves. */
function travel(start: () => void): void {
  clearTimeout(releaseTimer);
  pinching = false;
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

/** Zooms, and says which child to open in a card where none has the focus yet. */
function zoomBy(levels: number, choose: (card: Shape) => number): void {
  nav.zoomBy(levels, choose);
  journey.interrupt();
  aim();
}

/** Comes to rest on a clear level, unless more follows very soon. */
function letGo(direction: number): void {
  clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => {
    pinching = false;
    if (feel.pull > 0) nav.settle(direction);
    aim();
  }, RELEASE_MS);
}

/** The child that will be at this height once the zoom is inside `card`. */
const under = (y: number) => (card: Shape): number => {
  const depth = card.id.split('.').length - 1;
  return childAt(card, y, layoutAt(depth, (s) => s.target), true);
};
const first = (): number => 0;

/** A pinch goes by where the pointer is, not by what the keys or an earlier visit left in focus. */
function startPinch(event: WheelEvent): void {
  if (journey.current) {
    // The journey was already heading further than the cards have come.
    nav.holdAt(zoom.value, feel.pull);
    return;
  }
  if (event.deltaY >= 0) return;
  nav.forgetDeeper();
  // Beside the cards the pointer is on a name, which says nothing about the card at that height.
  if (event.target instanceof Node && host.contains(event.target)) {
    nav.focusChild(childAt(nav.current(), stageY(event), boxes, false));
  }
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
  pointerY = stageY(event);
  showCursor();
  // Cards passing under the pointer during a journey or a tour were not chosen by it.
  if (journey.current || tour.caption !== undefined) return;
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
    if (!pinching) startPinch(event);
    pinching = true;
    zoomBy(Math.max(-LARGEST_STEP, Math.min(LARGEST_STEP, levels)), under(stageY(event)));
    // A step of real scrolling is meant, however small. A small pinch falls back.
    letGo(scrolling ? levels : 0);
  },
  { passive: false },
);

host.addEventListener('click', (event) => {
  nav.settle();
  const card = nav.current();
  if (!opensAt(card, stageY(event))) return;
  nav.forgetDeeper();
  nav.focusChild(childAt(card, stageY(event), boxes, true));
  zoomBy(1, first);
});

// After using the header with the mouse, the keys should go back to moving between cards.
let pressed: HTMLElement | null = null;
document.querySelector('header')?.addEventListener('pointerdown', (event) => {
  pressed = (event.target as Element).closest<HTMLElement>('summary, button, input');
});
window.addEventListener('pointerup', () => {
  pressed?.blur();
  pressed = null;
});

window.addEventListener('keydown', (event) => {
  // A control keeps the keys it needs for itself; the others go on moving between cards.
  const control = event.target instanceof Element && event.target.closest('input, button, select, summary');
  if (control && control.matches('select')) return;
  if (control && control.matches('input') && event.key.startsWith('Arrow')) return;
  if (control && control.matches('button, summary') && event.key === 'Enter') return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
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
      zoomBy(1, first);
      break;
    case 'Escape':
    case 'ArrowLeft':
      nav.settle();
      if (event.key === 'Escape' && journey.returnsTo !== undefined) {
        travel(() => journey.back(reducedMotion.matches));
        break;
      }
      zoomBy(-1, first);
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
