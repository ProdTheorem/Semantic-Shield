import type { Card } from './content/content';
import { loadOwnTopics, missingTopic } from './content/own-topics';
import { chooseTopic, loadTopics } from './content/topics';
import { watchCtrlKey } from './input/ctrl-key';
import { translateSafariPinch } from './input/safari-pinch';
import { heightForAll } from './layout/detail';
import { anchorForDrag, anchorForZoom, blend, computeGalaxy, GROWS_FROM, arrived, overviewPoint, unfold, withRoomAbove, type GalaxyBox, type Point } from './layout/galaxy';
import { computeLayout, HEADER, NO_EXTRA, type Box, type Extra, type Shape } from './layout/layout';
import { nearby, type Direction } from './layout/nearby';
import { makeRoom, type Item } from './layout/opened';
import { LANDSCAPE, placeCards, PORTRAIT, type Picture, type Places } from './layout/places';
import { spring, step, type Spring } from './motion/spring';
import { Journey } from './navigation/journey';
import { Navigator, type Place } from './navigation/navigator';
import { AddressBar } from './view/address-bar';
import { buildControls, loadFeel } from './view/controls';
import { DebugOverlay } from './view/debug';
import { factRows } from './view/extras';
import { buildFinder } from './view/finder';
import { bringIntoView } from './view/in-view';
import { LinkLayer } from './view/links';
import { buildOwnTopic, OWN } from './view/own-topic';
import { buildPalettePicker } from './view/palette';
import { showProblems } from './content/problems';
import { Scale } from './view/scale';
import { ScreenReader } from './view/screen-reader';
import { buildHeading } from './view/heading';
import { pulseTime, Sky } from './view/sky';
import { Stage } from './view/stage';
import { measureText } from './view/text-room';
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

// Every file in content/ becomes a topic, named after the file. The files are loaded as plain text
// and parsed here, so that a broken one is reported instead of stopping the whole app.
const files = {
  ...import.meta.glob<string>('../content/*.json', { eager: true, query: '?raw', import: 'default' }),
  // Practice topics, only in the build the browser tests use. Visitors never get them.
  ...(import.meta.env.MODE === 'e2e' ? import.meta.glob<string>('../tests/topics/*.json', { eager: true, query: '?raw', import: 'default' }) : {}),
};
const loaded = loadTopics(files);
const { topics, broken } = loaded;
const FIRST_TOPIC = 'movies-and-books';
// The topics a visitor added come after ours.
const own = loadOwnTopics();
for (const [name, card] of own.topics) topics.set(name, card);
const asked = new URLSearchParams(location.search).get('topic') ?? FIRST_TOPIC;
const chosen = chooseTopic(loaded, asked, FIRST_TOPIC);
showProblems(byId('problems'), [
  ...(chosen?.notice ? [chosen.notice] : []),
  ...missingTopic(asked, own),
  ...[...broken, ...own.broken].map((file) => file.problem),
]);
if (!chosen) throw new Error('No file in content/ could be loaded');
const { name: topic, card: root } = chosen;
const host = byId('stage');
const nav = new Navigator(root);
/** In the galaxy the cards of the topic are inside it, so a link to one of them arrives a level deeper. */
const journey = new Journey(nav, () => Number(galaxy.target === 1));
const stage = new Stage(host, root);
const sky = new Sky(host, root);
const heading = buildHeading(host, root);
const widths = stage.titleWidths();
const pairs: [string, string][] = [];
const pair = (card: typeof root): void => {
  // Two cards that link to each other count once.
  for (const to of card.links) if (!pairs.some(([a, b]) => a === to && b === card.id)) pairs.push([card.id, to]);
  card.children.forEach(pair);
};
pair(root);
/** Worked out once per topic and shape, never while something moves. */
const placings = new Map<Picture, Places>();
const placedFor = (picture: Picture): Places => {
  const known = placings.get(picture) ?? placeCards(root, pairs, (id) => widths.get(id) ?? 0, picture);
  placings.set(picture, known);
  return known;
};
/** With room for the heading, which goes by the size of the window. */
let places: Places;
const askedView = new URLSearchParams(location.search).get('view');
/** 1 is the galaxy, 0 the list. In between, every card is on its way from one to the other. */
const galaxy = spring(askedView === 'list' ? 0 : 1);
const anchor = { x: spring(0), y: spring(0) };
const reader = new ScreenReader(byId('status'), host);
/** Travels to a card and remembers the way back, also when no line leads there. */
const goAlong = (id: string): void => {
  // Going back should find the card the link is on in focus.
  address.settle(place(), journey.wayBack, { id: nav.place().id, byLink: false });
  travel(() => journey.follow(id, reducedMotion.matches), id);
  // At once, so that Back works on the way as well.
  if (journey.heading) address.settle(journey.heading, journey.wayBack);
};
const links = new LinkLayer(byId('links'), host, root, goAlong);
const scale = new Scale(byId('links'), root);
const showTrail = buildTrail(byId('trail'), (level) => {
  nav.zoomTo(level);
  journey.interrupt();
  aim();
  // The path itself stays in view, because the keyboard may be on it.
  speak();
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

/** The card that is open in the galaxy, and how far every card is opened and has stepped aside. */
let opened: string | undefined;
/** How far it had stepped aside when it opened. It opens there, and not where the pointer has just left. */
let openedAt: Point = { x: 0, y: 0 };
const opening = new Map<string, { open: Spring; x: Spring; y: Spring }>();
const partners = new Map<string, string[]>();
/** More cards than this opening at once would hide the galaxy. Their lines still light up. */
const MOST_PARTNERS = 4;
/** Up to here, as on a phone, one open card already takes the whole width. As in the style sheet. */
const NARROW = 600;
/** Up to here the names of linked cards lie below their card and not beside it. */
const NAMES_BELOW = 720;
/** Without cards inside the main cards, the names of linked cards can lie at the bottom of their card. */
const flat = root.children.every((card) => card.children.length === 0);
const prepareOpening = (card: typeof root): string[] => {
  const inner = card.children.flatMap(prepareOpening);
  const own = [...card.links, ...card.backlinks];
  // A card without links of its own shows where the cards inside it lead.
  const family = `${card.id}.`;
  partners.set(card.id, [...new Set(own.length > 0 ? own : inner)].filter((id) => !id.startsWith(family)));
  if (card !== root) opening.set(card.id, { open: spring(0), x: spring(0), y: spring(0) });
  return [...own, ...inner];
};
prepareOpening(root);

let extras = new Map<string, Extra>();
let boxes = new Map<string, GalaxyBox>();
const debug = new DebugOverlay(byId('debug'), host, stage, zoom, () => boxes);
let size = { width: 0, height: 0 };
/** A long list needs more height than the window has, and the galaxy never does. */
let heights = { list: 0, galaxy: 0 };
let needs = { list: 0, galaxy: 0 };
/**
 * How far the list was scrolled when the galaxy took over, whose page does not scroll. While the views
 * change, the one you are leaving is moved by this, so that nothing on the screen jumps.
 */
let listScroll = 0;
const shifts = (): { list: number; galaxy: number } =>
  galaxy.target === 0 ? { list: 0, galaxy: listScroll } : { list: -listScroll, galaxy: 0 };
let field = { x: 0, width: 0 };
let frame = 0;
let lastTime = 0;
let releaseTimer = 0;
let pinching = false;

/** The same boxes, this much lower. */
function moved<T extends Box>(all: Map<string, T>, by: number): Map<string, T> {
  if (by !== 0) for (const [id, box] of all) all.set(id, { ...box, y: box.y + by });
  return all;
}

function layoutAt(at: number, read: (s: Spring) => number, aside = true): Map<string, GalaxyBox> {
  const input = {
    root,
    ...size,
    zoom: at,
    openness: feel.openness,
    headroom: (id: string) => stage.headroom(id),
    attention: (id: string) => (attention.get(id) ?? []).map(read),
    extra: (id: string) => extras.get(id) ?? NO_EXTRA,
    field,
    anchor: { x: read(anchor.x), y: read(anchor.y) },
    opening: (id: string) => {
      const [springs, size] = [opening.get(id), stage.openSize(id)];
      if (!springs || !size) return undefined;
      return { open: read(springs.open), size, aside: aside ? { x: read(springs.x), y: read(springs.y) } : { x: 0, y: 0 } };
    },
  };
  const part = read(galaxy);
  const shift = shifts();
  const list = part < 1 ? moved(computeLayout({ ...input, height: heights.list }), shift.list) : undefined;
  if (part <= 0) return blend(list, undefined, part);
  return blend(list, moved(computeGalaxy({ ...input, height: heights.galaxy, places }), shift.galaxy), part);
}

/** Whether the galaxy is what you see and steer, and not a card inside it. */
const isFar = (): boolean => galaxy.target === 1 && zoom.target < 0.5;
/** Where you are, for the web address. In the galaxy no card has been chosen yet, whatever the pointer is on. */
const place = (): Place => (isFar() ? { id: root.id, level: 0 } : nav.place());
const view = (): { places: Places; field: typeof field; height: number; anchor: Point } => ({
  places,
  field,
  height: heights.galaxy,
  anchor: { x: anchor.x.target, y: anchor.y.target },
});

/** When a linked card starts to open, and how far the light has come by then. */
const waking = new Map<string, number>();
const WAKES_AT = 0.5;

const mostPartners = (): number => (field.width > NARROW ? MOST_PARTNERS : 0);

/** Opens a card in the galaxy, its connected cards halfway, and lights the lines between them. */
function openCard(id: string | undefined): void {
  clearTimeout(openTimer);
  waiting = undefined;
  if (id === opened) return;
  opened = id;
  found = undefined;
  const own = opening.get(id ?? '');
  openedAt = { x: own?.x.target ?? 0, y: own?.y.target ?? 0 };
  const others = id === undefined ? [] : (partners.get(id) ?? []);
  sky.shine(new Set(id === undefined ? [] : [...opening.keys()].filter((key) => key === id || key.startsWith(`${id}.`))), new Set(others));
  const half = new Set(others.slice(0, mostPartners()));
  const asking = cards.get(id ?? '');
  if (asking) stage.explain(asking);
  // The light of the line wakes the card at its end.
  waking.clear();
  const from = boxes.get(id ?? '');
  if (from && !reducedMotion.matches) {
    for (const key of half) {
      const to = boxes.get(key);
      const way = to ? Math.hypot(to.x + to.width / 2 - from.x - from.width / 2, to.y + to.height / 2 - from.y - from.height / 2) : 0;
      if (opening.get(key)?.open.value === 0) waking.set(key, performance.now() + WAKES_AT * pulseTime(way));
    }
  }
  for (const [key, springs] of opening) springs.open.target = key === id ? 1 : half.has(key) ? 0.5 : 0;
  if (id !== undefined) nav.pointAt(id.split('.').slice(0, 2).join('.'));
  aim();
}

/** Gives open cards their room. Where the cards are heading decides, not where they are now. */
function stepAside(): void {
  const items: Item[] = [];
  if (opened !== undefined && isFar()) {
    for (const [id, box] of layoutAt(zoom.target, (s) => s.target, false)) {
      const at = id === opened ? { ...box, x: box.x + openedAt.x, y: box.y + openedAt.y } : box;
      if (box.open > 0 || box.depth === 1) items.push({ id, box: at });
    }
  }
  // Cards outside the window stay there, instead of being pulled in to its edge.
  const seen = items.filter(({ id, box }) => {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const inView = x > field.x && x < field.x + field.width && y > 0 && y < size.height;
    return inView || (opening.get(id)?.open.target ?? 0) > 0;
  });
  // The open card first, then its connected cards, then the titles.
  const rank = (id: string): number => opening.get(id)?.open.target ?? 0;
  seen.sort((a, b) => rank(b.id) - rank(a.id));
  const room = makeRoom(seen, { ...field, height: size.height });
  for (const [id, { x, y }] of opening) {
    const from = id === opened && room.has(id) ? openedAt : { x: 0, y: 0 };
    x.target = from.x + (room.get(id)?.x ?? 0);
    y.target = from.y + (room.get(id)?.y ?? 0);
  }
}

/** Opens what the pointer rests on or moves slowly over. The short wait keeps cards from opening while it passes over them. */
let openTimer = 0;
/** The card that is waiting to open. */
let waiting: string | undefined;
/** The card found by its title. It stays open until the pointer comes to a card, because it is somewhere else. */
let found: string | undefined;
const OPEN_AFTER = 90;
const CLOSE_AFTER = 220;
/** Pixels per millisecond. Slower than this someone is looking at a card, and not on the way to another. */
const LOOKING = 0.3;
function openUnderPointer(speed: number): void {
  const id = cardAt(false)?.id;
  // Between two cards every move starts the wait anew, so that nothing closes on the way to a linked card.
  if (id !== undefined && id === waiting && speed < LOOKING) return;
  clearTimeout(openTimer);
  waiting = undefined;
  if (id === opened || (id === undefined && opened === found)) return;
  waiting = id;
  openTimer = window.setTimeout(() => openCard(id), id === undefined ? CLOSE_AFTER : OPEN_AFTER);
}

function stopWaiting(): void {
  clearTimeout(openTimer);
  waiting = undefined;
}

function moveAnchor(to: Point, atOnce: boolean): void {
  for (const side of ['x', 'y'] as const) {
    anchor[side].target = to[side];
    if (atOnce) Object.assign(anchor[side], { value: to[side], velocity: 0 });
  }
}

function aim(): void {
  zoom.target = nav.target(feel.pull);
  // Inside a card, the way out leads back to where that card is in the galaxy.
  const main = root.children[nav.focusOf(root.id) ?? -1];
  if (main && zoom.target >= 1) moveAnchor(overviewPoint(view(), main.id), zoom.value < 0.001);
  host.classList.toggle('far', isFar());
  // On the way into a card it stays open, so that it only grows. The others close.
  if (!isFar() && opened !== undefined) {
    const kept = zoom.target >= 0.5 && galaxy.target === 1 ? opened : undefined;
    openCard(undefined);
    const springs = opening.get(kept ?? '');
    if (springs) springs.open.target = 1;
  }
  // Back in the galaxy before the way in was finished: the card that stayed open closes too.
  if (isFar() && opened === undefined) for (const { open } of opening.values()) open.target = 0;
  stepAside();
  for (const [id, springs] of attention) {
    const focus = nav.focusOf(id);
    springs.forEach((s, index) => {
      s.target = focus === undefined ? 1 / springs.length : Number(index === focus);
    });
  }
  const path = nav.path();
  showTrail(path.map(({ id }) => ({ id, title: cards.get(id)?.title ?? '' })));
  reader.hideBehind(path);
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

/** What the lines show in the galaxy, in words: the card around this one and the cards it is linked to. */
function around(card: Card): string {
  const parent = cards.get(card.id.split('.').slice(0, -1).join('.'));
  const linked = [...card.links, ...card.backlinks];
  const named = (ids: readonly string[], sort: string): string[] => {
    if (ids.length === 0) return [];
    const more = ids.length > MOST_NAMED ? ` and ${ids.length - MOST_NAMED} more` : '';
    return [`. ${sort} ${ids.slice(0, MOST_NAMED).map((id) => cards.get(id)?.title ?? '').join(', ')}${more}`];
  };
  return [
    ...(parent && parent !== root ? [`. Inside ${parent.title}`] : []),
    ...(root.linkSorts?.flatMap((sort, at) => named(linked.filter((id) => card.sorts[id] === at), `${sort}:`)) ?? named(linked, 'Linked to')),
  ].join('');
}
const MOST_NAMED = 4;

/** Reads out where you are. Not for a card the pointer merely passes, and on a journey only at its end. */
function speak(chosenView?: string): void {
  // In the galaxy it is the open card that counts, which can lie inside the one in focus.
  if (isFar() && opened !== undefined) {
    const chosen = cards.get(opened);
    reader.say({ inside: root, chosen, more: chosen ? around(chosen) : '', ...(chosenView === undefined ? {} : { view: chosenView }) });
    return;
  }
  const { id } = nav.place();
  const inside = cards.get(nav.current().id);
  if (!inside || journey.current) return;
  const chosen = id === inside.id ? undefined : cards.get(id);
  // The names come before the header in the page, so from the path or a control, Tab leads away from them.
  const tabReaches = !document.querySelector('header')?.contains(document.activeElement);
  reader.say({
    inside,
    chosen,
    more: links.describe(id, journey.returnsTo, tabReaches),
    dimensions: root.dimensions,
    ...(chosenView === undefined ? {} : { view: chosenView }),
  });
}

/** After every move someone made on purpose. */
function arrive(): void {
  speak();
  if (journey.current) return;
  bringIntoView(host, layoutAt(zoom.target, (s) => s.target).get(nav.place().id), reducedMotion.matches);
}

/** The galaxy unfolds once, when the page opens. Nothing waits for it: cards can be used on the way. */
const ARRIVAL_MS = 750;
let arrival = galaxy.value === 1 && !reducedMotion.matches ? 0 : 1;

function tick(now: number): void {
  const elapsed = now - lastTime;
  const dt = Math.min(0.05, Math.max(0, elapsed / 1000));
  lastTime = now;
  const speed = reducedMotion.matches ? REDUCED_MOTION_SPEED : feel.speed;
  let moving = step(zoom, speed, dt);
  if (arrival < 1) {
    // By the same steps as the springs, so that a page that starts slowly does not skip it.
    arrival = Math.min(1, arrival + (dt * 1000) / ARRIVAL_MS);
    moving = true;
  }
  for (const s of [galaxy, anchor.x, anchor.y]) moving = step(s, speed, dt) || moving;
  for (const springs of attention.values()) {
    for (const s of springs) moving = step(s, speed, dt) || moving;
  }
  // From this far away nobody sees which card has the attention, so a journey does not wait for it.
  if (journey.current && galaxy.value === 1 && zoom.value < GROWS_FROM) {
    for (const s of attention.get(root.id) ?? []) Object.assign(s, { value: s.target, velocity: 0 });
  }
  // Once inside, a card is closed in the galaxy behind it, ready for the way back.
  if (zoom.value > 0.98 && !isFar()) for (const { open } of opening.values()) Object.assign(open, { value: 0, velocity: 0, target: 0 });
  for (const [id, { open, x, y }] of opening) {
    const asleep = (waking.get(id) ?? 0) > now && open.target > 0;
    for (const s of asleep ? [x, y] : [open, x, y]) moving = step(s, speed, dt) || moving;
    moving ||= asleep;
  }
  moving = sky.advance(now, reducedMotion.matches) || moving;
  draw();
  if (journey.current && journey.advance(distanceLeft())) {
    aim();
    arrive();
    moving = true;
  }
  if (!moving && !pinching) address.settle(place(), journey.wayBack);
  debug.frame(elapsed, moving);
  frame = moving ? requestAnimationFrame(tick) : 0;
}

function draw(): void {
  host.classList.toggle('arriving', arrival < 1);
  boxes = unfold(layoutAt(zoom.value, (s) => s.value), arrival, size.width, size.height);
  const { id } = nav.place();
  stage.draw(boxes, isFar() ? (opened ?? id) : id);
  const visible = stage.visible();
  // From far away the galaxy draws the lines itself.
  const near = galaxy.value > 0.5 && zoom.value < 0.6 && !journey.current ? '' : id;
  links.draw(boxes, visible, near, journey.current, journey.returning);
  scale.draw(boxes, visible, near);
  host.classList.toggle('galaxy', galaxy.value > 0);
  const intro = Math.max(0, 1 - galaxy.value / 0.35);
  host.classList.toggle('no-intro', intro === 0);
  host.style.setProperty('--intro', String(intro));
  const strength = galaxy.value * (1 - Math.min(1, Math.max(0, (zoom.value - 0.35) / 0.4)));
  const shift = shifts().galaxy;
  host.style.setProperty('--galaxy-shift', `${shift}px`);
  // The lines come last, when there is something for them to join.
  sky.draw(boxes, zoom.value, strength * arrived(arrival, 1), shift);
  // On a phone the titles that step aside for an open card need its place.
  const covered = field.width > NARROW ? 0 : Math.max(0, ...[...opening.values()].map(({ open }) => open.value));
  heading.show(galaxy.value * (1 - Math.min(1, zoom.value / 0.12)) * (1 - Math.min(1, covered)));
  showCursor();
}

/** Where the pointer was last seen, from the top of the stage. */
let pointerY: number | undefined;

/** Whether a click there opens a card. Above the first inner card is the text of the card you are in. */
function opensAt(card: Shape, y: number): boolean {
  if (isFar()) return true;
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

/** Starts a journey and moves. `along` is the card at the other end, when it goes along a link. */
function travel(start: () => void, along?: string): void {
  if (along !== undefined) address.choose({ id: along, byLink: true });
  clearTimeout(releaseTimer);
  pinching = false;
  start();
  aim();
}

/** The child of `card` at a height on the stage, or the nearest one when `nearest` is set. */
function childAt(card: Shape, y: number, from: Map<string, GalaxyBox>, nearest: boolean): number {
  if (card === root && isFar()) return cardAt(nearest)?.index ?? -1;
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

/** The card at the pointer in the galaxy, and the place of the main card it belongs to. */
function cardAt(nearest: boolean): { id: string; index: number } | undefined {
  let best: { id: string; index: number } | undefined;
  let bestDistance = nearest ? Infinity : 10;
  let bestOpen = -1;
  const look = (card: Shape, index: number): void => {
    const box = boxes.get(card.id);
    if (!box) return;
    const beside = Math.max(box.x - pointer.x, pointer.x - (box.x + box.width), 0);
    const above = Math.max(box.y - pointer.y, pointer.y - (box.y + box.height), 0);
    const distance = Math.hypot(beside, above);
    // Where two lie over each other, the one that is more open is on top.
    if (distance < bestDistance || (distance === bestDistance && box.open > bestOpen)) {
      best = { id: card.id, index };
      bestDistance = distance;
      bestOpen = box.open;
    }
    for (const child of card.children) look(child, index);
  };
  root.children.forEach(look);
  return best;
}

/** Where the pointer is on the stage. Kept, because a zoom in the galaxy goes towards it. */
let pointer: Point = { x: 0, y: 0 };
const fromMiddle = ({ x, y }: Point): Point => ({ x: x - field.x - field.width / 2, y: y - size.height / 2 });

const stageY = (event: MouseEvent): number => {
  const { left, top } = host.getBoundingClientRect();
  pointer = { x: event.clientX - left, y: event.clientY - top };
  return pointer.y;
};

/** Zooms, and says which child to open in a card where none has the focus yet. */
function zoomBy(levels: number, choose: (card: Shape) => number): void {
  const before = zoom.target;
  const wasFar = isFar();
  nav.zoomBy(levels, choose);
  // Going in keeps what is under the pointer in place. Going out always leads to the whole galaxy.
  const after = nav.target(feel.pull);
  if (wasFar && pinching && after > before) {
    moveAnchor(anchorForZoom(view(), fromMiddle(pointer), before, after), zoom.value < 0.001);
  }
  journey.interrupt();
  aim();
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
    nav.forgetDeeper(journey.current.to);
    return;
  }
  nav.forgetDeeper();
  if (event.deltaY >= 0) return;
  // Beside the cards the pointer is on a name, which says nothing about the card at that height.
  if (event.target instanceof Node && host.contains(event.target)) {
    const far = isFar();
    nav.focusChild(childAt(nav.current(), stageY(event), boxes, far));
    // Pointing at a dot means that card, not the row that happens to come up under the pointer.
    const id = far ? cardAt(false)?.id : undefined;
    if (id !== undefined) nav.pointAt(id);
  }
}

const cards = new Map<string, Card>();
const collect = (card: Card): void => {
  cards.set(card.id, card);
  card.children.forEach(collect);
};
collect(root);

/** Where the web address says you are. Back and Forward move there, along the same springs. */
const address = new AddressBar(topic, root, topic === asked, () => shownView(), (to, cameFrom) => {
  clearTimeout(releaseTimer);
  pinching = false;
  journey.visit(to, cameFrom, reducedMotion.matches);
  aim();
}, (at, cameFrom) => {
  if (journey.current) return;
  journey.remember(at, cameFrom);
  aim();
  // Only now is it known where Escape returns to.
  speak();
});

/** In a short window the page scrolls, so every card always has room for all it has to show. */
const needsOf = (card: Card): number => heightForAll(card.children.length, factRows(card), extras.get(card.id)) + 2;

function reserveRoom(): void {
  host.style.setProperty('--stage-width', `${host.clientWidth}px`);
  extras = measureText(root, host);
  stage.reserve(extras);
  links.keepClear((id) => HEADER + (extras.get(id)?.text ?? 0));
  host.style.setProperty('--title-extra', `${extras.get(root.id)?.title ?? 0}px`);
  // In the galaxy the cards of the topic are spread out, so only what is inside them has to fit.
  const galaxy = Math.max(...[...cards.values()].filter((card) => card !== root).map(needsOf));
  needs = { list: Math.max(galaxy, needsOf(root)), galaxy };
}

/** The widths the text was last wrapped for. */
let wrappedFor = '';

function measure(): void {
  // The text goes by the window, which can change width while the cards keep theirs.
  const wide = `${host.clientWidth} ${window.innerWidth}`;
  if (wide !== wrappedFor) {
    wrappedFor = wide;
    reserveRoom();
  }
  // A page that gets shorter, even for a moment, loses its place.
  const scrolled = window.scrollY;
  const heightFor = (need: number, far = true): number => {
    host.style.minHeight = `${need}px`;
    host.classList.toggle('names-inside', far && flat);
    // In a low window the names would cover the text of their card, and keep a place of their own.
    const covers = (card: Card): boolean => needsOf(card) + links.heightOf(card.id) > host.clientHeight;
    if (far && flat && window.innerWidth <= NAMES_BELOW && root.children.some(covers)) host.classList.remove('names-inside');
    return host.clientHeight;
  };
  heights = { list: heightFor(needs.list, false), galaxy: heightFor(needs.galaxy) };
  const height = galaxy.target === 0 ? heightFor(needs.list, false) : heights.galaxy;
  // Last, because a page that scrolls can have a bar that takes some of the width.
  size = { width: host.clientWidth, height };
  if (window.scrollY !== scrolled) window.scrollTo({ top: scrolled, behavior: 'instant' });
  field = { x: -host.getBoundingClientRect().left, width: document.documentElement.clientWidth };
  const upright = field.width <= NARROW && heights.galaxy > field.width;
  places = withRoomAbove({ places: placedFor(upright ? PORTRAIT : LANDSCAPE), field, height: heights.galaxy }, heading.fit(field));
  sky.resize(field, heights.galaxy);
  stage.measure();
  draw();
  debug.scrolled();
}

// Measure before listening, so the very first pointer movement already finds a card.
measure();
const resized = (): void => {
  measure();
  // A phone that is turned upright has room for fewer open cards.
  const allowed = new Set((partners.get(opened ?? '') ?? []).slice(0, mostPartners()));
  for (const [id, { open }] of opening) if (open.target === 0.5 && !allowed.has(id)) open.target = 0;
  // Open cards need room in the new window.
  aim();
};
new ResizeObserver(resized).observe(host);
// The window can change while the column of cards keeps its size.
window.addEventListener('resize', resized);

/** Where a drag started, and whether it has moved enough to be one instead of a click. */
let drag: { x: number; y: number; from: Point; moved: boolean } | undefined;
const DRAG_FROM = 4;
host.addEventListener('pointerdown', (event) => {
  drag = undefined;
  if (event.button !== 0) return;
  if (isFar()) stopWaiting();
  drag = { x: event.clientX, y: event.clientY, from: view().anchor, moved: false };
});
window.addEventListener('pointerup', () => {
  host.classList.remove('dragging');
  // The click that follows still has to know that this was a drag.
  setTimeout(() => (drag = undefined));
});

function dragTo(event: PointerEvent): boolean {
  if (!drag) return false;
  const moved = { x: event.clientX - drag.x, y: event.clientY - drag.y };
  if (!isFar()) {
    // There is nothing to drag inside a card, but letting go is no click either.
    if (Math.hypot(moved.x, moved.y) >= DRAG_FROM) drag.moved = true;
    return false;
  }
  if (!drag.moved && Math.hypot(moved.x, moved.y) < DRAG_FROM) return true;
  if (!drag.moved) host.setPointerCapture(event.pointerId);
  drag.moved = true;
  // From furthest away everything is in the window, and nothing moves.
  host.classList.toggle('dragging', zoom.value > 0.02);
  moveAnchor(anchorForDrag({ ...view(), anchor: drag.from }, moved, zoom.value), true);
  aim();
  return true;
}

/** Where the pointer was at the last move, and when. */
let passed = { x: 0, y: 0, at: 0 };
host.addEventListener('pointermove', (event) => {
  const speed = Math.hypot(event.clientX - passed.x, event.clientY - passed.y) / Math.max(1, event.timeStamp - passed.at);
  passed = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  if (dragTo(event)) return;
  pointerY = stageY(event);
  showCursor();
  // Cards passing under the pointer during a journey were not chosen by it.
  if (journey.current) return;
  nav.focusChild(childAt(nav.current(), stageY(event), boxes, false));
  if (isFar()) openUnderPointer(speed);
  aim();
});
host.addEventListener('pointerleave', () => {
  stopWaiting();
  if (opened === found) return;
  openTimer = window.setTimeout(() => openCard(undefined), CLOSE_AFTER);
});

// Clicking a link leaves the pointer beside the cards, so a pinch works there too.
// Everywhere else it belongs to the browser, so the page can still be magnified.
const onCards = (x: number, y: number): boolean => {
  const { top, bottom } = host.getBoundingClientRect();
  return links.covers(x, y) || (isFar() && y >= top && y <= bottom);
};
translateSafariPinch(document.body, onCards);
const ctrlHeld = watchCtrlKey();
document.body.addEventListener(
  'wheel',
  (event) => {
    // Two fingers on a trackpad move around in the galaxy, as they do in a map.
    if (!event.ctrlKey && isFar() && zoom.value > 0.02 && onCards(event.clientX, event.clientY)) {
      event.preventDefault();
      moveAnchor(anchorForDrag(view(), { x: -event.deltaX, y: -event.deltaY }, zoom.value), true);
      aim();
      return;
    }
    // Chrome, Edge and Firefox report a trackpad pinch as a wheel event with Ctrl held.
    if (!event.ctrlKey || !onCards(event.clientX, event.clientY)) return;
    event.preventDefault();
    const levels = (-event.deltaY / PINCH_PER_LEVEL) * feel.pinch;
    const scrolling = ctrlHeld();
    if (!pinching) startPinch(event);
    pinching = true;
    zoomBy(Math.max(-LARGEST_STEP, Math.min(LARGEST_STEP, levels)), under(stageY(event)));
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => {
      pinching = false;
      // A step of real scrolling is meant, however small. A small pinch falls back.
      // In the galaxy every distance is a clear one, so there you stay where you let go.
      if (feel.pull > 0 && !isFar()) nav.settle(scrolling ? levels : 0);
      aim();
      speak();
    }, RELEASE_MS);
  },
  { passive: false },
);

/** From the galaxy into a card. You arrive in the list around it, with that card in focus, or as deep as you say. */
function enter(id: string, level = Math.max(1, id.split('.').length - 2)): void {
  travel(() => {
    nav.forgetDeeper();
    nav.goTo({ id, level });
    journey.interrupt();
  });
  // At once, so that the browser's Back works while the card is still growing.
  address.settle(place(), journey.wayBack, { id, byLink: false });
}

const ARROWS: Partial<Record<string, Direction>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** In the galaxy an arrow opens the closest card in that direction. The first one opens the card in focus. */
function openTowards(direction: Direction): void {
  const start = opened ?? nav.place().id;
  const first = root.children[0]?.id ?? '';
  const id = opened === undefined ? (start === root.id ? first : start) : nearby(places.spots, start, direction);
  if (id !== undefined) openInView(id);
}

function openInView(id: string): void {
  openCard(id);
  const box = boxes.get(id);
  // Zoomed in, the next card can lie outside the window.
  const outside = box && (box.x < field.x || box.x + box.width > field.x + field.width || box.y < 0 || box.y + box.height > size.height);
  if (outside) moveAnchor(overviewPoint(view(), id), false);
  aim();
}

host.addEventListener('click', (event) => {
  if (drag?.moved) return;
  // Voice control and screen readers click on a card without a place in the window.
  if (event.detail === 0) {
    const id = event.target instanceof Element ? event.target.closest<HTMLElement>('.card')?.dataset.id : undefined;
    if (id === undefined || id === nav.current().id) return;
    if (isFar()) enter(id);
    else enter(id, id.split('.').length - 1);
    arrive();
    return;
  }
  stageY(event);
  if (isFar()) {
    const id = cardAt(false)?.id;
    // A finger cannot point, so the first tap opens a card and the second goes in.
    if (event.pointerType === 'touch' && id !== opened) {
      openCard(id);
      arrive();
      return;
    }
    if (id === undefined) return;
    enter(id);
    return;
  }
  nav.settle();
  const card = nav.current();
  if (!opensAt(card, stageY(event))) return;
  nav.forgetDeeper();
  nav.focusChild(childAt(card, stageY(event), boxes, true));
  zoomBy(1, first);
  arrive();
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
  const arrow = ARROWS[event.key];
  if (isFar() && arrow) {
    event.preventDefault();
    journey.stop();
    openTowards(arrow);
    arrive();
    return;
  }
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      nav.moveFocus(event.key === 'ArrowDown' ? 1 : -1);
      address.choose({ id: nav.place().id, byLink: false });
      journey.stop();
      aim();
      break;
    case 'Enter':
    case 'ArrowRight':
      if (isFar() && opened !== undefined) {
        enter(opened);
        break;
      }
      nav.settle();
      zoomBy(1, first);
      break;
    case 'Escape':
    case 'ArrowLeft':
      if (isFar() && opened !== undefined) {
        const closed = cards.get(opened)?.title ?? '';
        openCard(undefined);
        speak(`${closed} closed`);
        event.preventDefault();
        return;
      }
      nav.settle();
      if (event.key === 'Escape' && journey.returnsTo !== undefined) {
        travel(() => journey.back(reducedMotion.matches), journey.returnsTo);
        break;
      }
      zoomBy(-1, first);
      break;
    default:
      return;
  }
  arrive();
  event.preventDefault();
});


const picker = byId('topic') as HTMLSelectElement;
for (const [name, card] of topics) picker.add(new Option(card.title, name, false, name === topic));
const shownView = (): 'galaxy' | 'list' => (galaxy.target === 0 ? 'list' : 'galaxy');
/** Another topic opens in the view you are using. */
const openTopic = (name = FIRST_TOPIC): void =>
  location.assign(`?topic=${encodeURIComponent(name)}${shownView() === 'galaxy' ? '' : `&view=${shownView()}`}`);
const openOwn = buildOwnTopic(picker, topic, own.topics, openTopic);
// Back brings the page as it was left, with the topic you went on to still in the menu.
window.addEventListener('pageshow', () => (picker.value = topic));
picker.addEventListener('change', () => (picker.value === OWN ? openOwn() : openTopic(picker.value)));

const viewButtons = [...byId('view').querySelectorAll('button')];
const showView = (): void => {
  for (const button of viewButtons) button.ariaPressed = String(button.value === shownView());
};
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    const [before, inside] = [galaxy.target, zoom.target >= 0.5];
    galaxy.target = Number(button.value !== 'list');
    // Leaving a card, the list starts at the top.
    if (galaxy.target !== before) listScroll = galaxy.target === 1 ? window.scrollY : inside ? 0 : listScroll;
    // Inside a card nothing would change, so the button also leads out to the view.
    clearTimeout(releaseTimer);
    pinching = false;
    nav.zoomTo(0);
    journey.interrupt();
    measure();
    if (galaxy.target === 0 && before === 1) window.scrollTo({ top: listScroll, behavior: 'instant' });
    showView();
    address.viewChanged();
    aim();
    speak(`${button.ariaLabel ?? ''} view`);
  });
}
showView();

buildFinder(byId('find'), root, (id) => {
  if (id === nav.current().id) return;
  if (isFar()) {
    openInView(id);
    found = id;
  } else goAlong(id);
  arrive();
});
buildPalettePicker(byId('palette'));
buildControls(byId('controls'), feel, aim);
const start = address.open();
nav.goTo(start.at);
journey.remember(start.at, start.cameFrom);
aim();
if (start.at.id !== root.id) {
  // Where the address says, without moving there.
  arrival = 1;
  for (const s of [zoom, ...[...attention.values()].flat()]) s.value = s.target;
}
speak();
