import { from, path, type Label, type Move, type Moment, type Picture } from './draw';

/**
 * A hovering hummingbird, seen from the side and a little from below. Its wings sweep forward and back
 * almost level, and turn over at each end. One beat takes 0.02 s, which no screen can show, so there
 * are two birds: one at its true speed, where the wings are a blur, and one a hundred times slower.
 */
const BEAT = 20;
const SLOWER = 100;
const LOOP = BEAT * SLOWER;

type Vector = [x: number, y: number, z: number];

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** From the bird's own space to the paper: x is back, y is up and z is towards you. */
function onPaper([x, y, z]: Vector): [number, number] {
  const tilt = rad(14); // The stroke runs a little downhill towards the front.
  const below = rad(24); // You look up at the bird.
  const [tx, ty] = [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
  return [tx, -(ty * Math.cos(below) + z * Math.sin(below))];
}

/**
 * The wing at a moment of the beat, from 0 to 1, as a matrix for the flat wing below. The first half is
 * the downstroke, from back to front. `side` is 1 for the wing on your side and -1 for the other.
 */
function wingAt(beat: number, side: 1 | -1): string {
  const sweep = rad(90 - 62 * Math.cos(2 * Math.PI * beat));
  const lift = rad(22);
  const span: Vector = [Math.cos(sweep) * Math.cos(lift), Math.sin(lift), side * Math.sin(sweep) * Math.cos(lift)];
  // The front edge leads on both strokes, so the wing has to turn over in between.
  const turn = Math.tanh(2.6 * Math.sin(2 * Math.PI * beat + 0.35)) / Math.tanh(2.6);
  const pitch = rad(90 - turn * 52);
  const ahead: Vector = [-Math.sin(sweep), 0, side * Math.cos(sweep)];
  const chord: Vector = [ahead[0] * Math.cos(pitch), Math.sin(pitch), ahead[2] * Math.cos(pitch)];
  const [a, b] = onPaper(span);
  const [c, d] = onPaper(chord);
  return `matrix(${[a, b, -c, -d, 0, 0].map((n) => n.toFixed(4)).join(', ')})`;
}

/** One flat wing, from the shoulder outwards. The front edge is the upper one. */
const BLADE = 'M0 -3C22 -13 70 -16 118 2C100 13 84 17 66 19C46 23 24 22 6 12Z';
const FEATHERS = 'M6 -3C30 -9 70 -10 116 2M34 -6L46 21M50 -8L62 19M66 -8L78 17M82 -7L92 14M96 -4L104 10';

const slowWing = (part: string, look: string, side: 1 | -1): string =>
  `<g class="${part}" style="transform:${wingAt(0.2, side)}">${path(`cover ${look}`, BLADE)}${from(2, path(look === 'faint' ? 'faint' : 'thin', FEATHERS))}</g>`;

const BODY = {
  bill: 'M-49 -37L-112 -52L-50 -44',
  head: 'M-17 -26C-16 -44 -30 -54 -42 -50C-51 -47 -53 -37 -48 -30C-44 -24 -40 -18 -36 -8',
  front: 'M-36 -8C-37 14 -26 38 -6 54C6 63 18 68 28 74',
  back: 'M-17 -26C-12 -16 0 -10 10 4C24 22 32 46 38 66',
  tail: 'M28 74L54 122L60 116L64 122L69 113L74 116L75 104L38 66',
  tailLines: 'M31 73L60 116M34 71L69 113',
  throat: 'M-48 -30C-40 -32 -30 -28 -24 -16C-28 -10 -32 -8 -36 -8',
  feathers: 'M-20 6q4 5 9 4M-14 20q4 5 9 4M-6 34q4 5 9 4M-4 8q4 5 9 4M4 24q4 5 9 4M12 44q4 5 9 4',
  foot: 'M8 62l-6 9M13 65l-5 9',
};
const OUTLINE = `${BODY.head}${BODY.front.replace('M-36 -8', '')}L54 122L60 116L64 122L69 113L74 116L75 104L38 66C32 46 24 22 10 4C0 -10 -12 -16 -17 -26Z`;

const body = [
  path('cover line', OUTLINE),
  path('line', BODY.bill),
  '<circle class="dot" cx="-38" cy="-41" r="2.5"/>',
  from(2, path('thin', BODY.throat + BODY.feathers + BODY.tailLines + BODY.foot)),
].join('');

const SHOULDER = 'translate(-8 -8)';

/** What an eye or a screen sees at full speed: every position of the wing at once. */
const blur = (look: string, side: 1 | -1): string => Array.from({ length: 24 }, (_, i) =>
  `<g transform="${wingAt(i / 24, side)}">${path(`${look} ghost`, 'M0 -3C22 -13 70 -16 118 2')}${path('haze', BLADE)}</g>`).join('');

const fast = (x: number, y: number, size: number, lit = false): string =>
  `<g transform="translate(${x} ${y}) scale(${size})"><g transform="${SHOULDER}">${blur('thin', -1)}</g>${body}<g transform="${SHOULDER}">${blur(lit ? 'lit' : 'thin', 1)}</g></g>`;

/** The slow bird. The wing lights up during the half of the beat its card is about. */
const slow = (x: number, y: number, size: number): string =>
  `<g transform="translate(${x} ${y}) scale(${size})"><g transform="${SHOULDER}">${slowWing('far', 'thin', -1)}</g>${body}<g transform="${SHOULDER}">${slowWing('near', 'line', 1)}<g class="near"><g class="lights">${path('lit glow', BLADE)}</g></g></g></g>`;

const STEPS = 40;
const beats = (part: string, side: 1 | -1): Move => ({
  part,
  moments: Array.from({ length: STEPS + 1 }, (_, i): Moment => [(i / STEPS) * LOOP, { transform: wingAt(i / STEPS, side) }]),
});

const lights = (half: 0 | 1): Move => ({
  part: 'lights',
  moments: half === 0
    ? [[0, { opacity: 0 }], [150, { opacity: 1 }], [850, { opacity: 1 }], [1000, { opacity: 0 }], [LOOP, { opacity: 0 }]]
    : [[0, { opacity: 0 }], [1000, { opacity: 0 }], [1150, { opacity: 1 }], [1850, { opacity: 1 }], [LOOP, { opacity: 0 }]],
});

/** Air pushed down below the bird. The arrows are as long as the share of the lift: about 70 or 30 percent. */
const air = (half: 0 | 1): { shapes: string; moves: Move[] } => {
  const far = half === 0 ? 70 : 30;
  const start = half * 1000;
  const look = (y: number, opacity: number) => ({ transform: `translateY(${y}px)`, opacity });
  const moments: Moment[] = [[start + 100, look(0, 0)], [start + 350, look(far * 0.35, 1)], [start + 800, look(far * 0.85, 1)], [start + 1000, look(far, 0)]];
  moments.unshift([0, look(0, 0)]);
  if (half === 0) moments.push([LOOP, look(far, 0)]);
  return {
    shapes: from(2, [304, 336, 368].map((x) => `<g transform="translate(${x} 232)"><g class="air">${path('lit', `M0 ${-far * 0.5}V0M-6 -7L0 0L6 -7`)}</g></g>`).join('')),
    moves: [{ part: 'air', moments }],
  };
};

const speeds: Label[] = [
  { text: 'true speed', x: 118, y: 306, from: 2 },
  { text: '50 beats a second', x: 118, y: 326 },
  { text: '100× slower', x: 430, y: 338, from: 2, lit: true },
];

const stroke = (half: 0 | 1): Picture => {
  const { shapes, moves } = air(half);
  return {
    shapes: fast(118, 190, 0.8) + slow(410, 150, 1.35) + shapes,
    labels: [...speeds, { text: half === 0 ? 'air goes down' : 'less air', x: 292, y: 214, align: 'end' }],
    loop: LOOP,
    still: half === 0 ? 330 : 1300,
    moves: [beats('near', 1), beats('far', -1), lights(half), ...moves],
    movesFrom: 2,
  };
};

/** A sound is air pressed together and let go again, once for every beat. */
const WAVE = 90;
const wave = `M${-WAVE} 0${Array.from({ length: 6 }, () => `q${WAVE / 4} -44 ${WAVE / 2} 0t${WAVE / 2} 0`).join('')}`;

export const wing = {
  'wing-down': stroke(0),
  'wing-up': stroke(1),
  'wing-hum': {
    shapes: fast(170, 170, 1.15, true) + from(2, [
      '<defs><clipPath id="UNIQUE"><path d="M310 0H580V360H310Z"/></clipPath></defs>',
      path('faint', 'M310 180H580'),
      `<g clip-path="url(#UNIQUE)"><g transform="translate(310 180)"><g class="wave">${path('lit', wave)}</g></g></g>`,
      path('thin', 'M400 232V244M490 232V244M400 238H490'),
    ].join('')),
    labels: [
      { text: 'true speed', x: 170, y: 330, from: 2 },
      { text: 'the sound, 100× slower', x: 445, y: 118, from: 2, lit: true },
      { text: 'one beat, 0.02 s', x: 445, y: 260 },
    ],
    loop: LOOP,
    still: 0,
    moves: [{ part: 'wave', moments: [[0, { transform: 'translateX(0px)' }], [LOOP, { transform: `translateX(${WAVE}px)` }]] }],
    movesFrom: 2,
  },
} satisfies Record<string, Picture>;

