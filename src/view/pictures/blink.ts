import { arc, around, circle, from, path, polar, timeline, type Move, type Picture, type Point } from './draw';

/** One blink takes 0.3 s: the lid falls in 0.1 s and rises in 0.2 s. Then the eye stays open for a while. */
const FALL = 100;
const RISE = 200;
const LOOP = 3000;
const START = 700;

/** A lid going from open (0) to shut (1) and back, as any look that depends on how shut it is. */
const lid = (part: string, look: (shut: number) => { transform?: string; opacity?: number }): Move => ({
  part,
  moments: [
    [0, look(0)],
    [START, { ...look(0), easing: 'ease-in-out' }],
    [START + FALL, { ...look(1), easing: 'cubic-bezier(0.3, 0, 0.3, 1)' }],
    [START + FALL + RISE, look(0)],
    [LOOP, look(0)],
  ],
});

const time = (lit?: 0 | 1) => timeline({ x: 180, y: 330 }, 240, [
  { ms: FALL, text: '0.1 s', lit: lit === 0 },
  { ms: RISE, text: '0.2 s', lit: lit === 1 },
], LOOP, START);

// ---- An open eye from the front ----

/** The line between the two corners. The edge of the lid flips over it, so it lands on the lower lid. */
const FLAT = 0.36;
const UPPER = 'M150 170C195 100 262 82 312 84C372 86 424 116 450 170';
const LOWER = 'C424 189.4 372 200.2 312 201C262 201.7 195 195.2 150 170';
const IRIS = { x: 303, y: 136 };

const lashes = [[196, 119, -16], [222, 104, -12], [250, 93, -8], [280, 87, -3], [312, 84, 3], [343, 88, 8], [372, 97, 12], [399, 112, 16], [423, 132, 19]]
  .map(([x = 0, y = 0, lean = 0]) => `M${x} ${y}q${lean * 0.1} -14 ${lean * 1.3} -23`).join('');

const lashFlip = 'style="transform-origin:300px 170px"';
const spokes = Array.from({ length: 24 }, (_, i) => {
  const a = polar(IRIS, 25, i * 15);
  const b = polar(IRIS, i % 2 ? 40 : 45, i * 15);
  return `M${a.x} ${a.y}L${b.x} ${b.y}`;
}).join('');

const ring = (rx: number, up: number, down: number): string =>
  `M${300 - rx} 166C${300 - rx} ${166 - up * 1.3} ${300 + rx} ${166 - up * 1.3} ${300 + rx} 166C${300 + rx} ${166 + down * 1.3} ${300 - rx} ${166 + down * 1.3} ${300 - rx} 166Z`;

const front = [
  `<defs><clipPath id="UNIQUE"><path class="opening" d="${UPPER}Z" ${lashFlip}/><path d="M450 170${LOWER}Z"/></clipPath></defs>`,
  from(2, `<g class="ring" ${around({ x: 300, y: 166 })}>${[[182, 116, 66], [203, 132, 84], [224, 148, 102]]
    .map(([rx = 0, up = 0, down = 0]) => path('lit fine', ring(rx, up, down))).join('')}</g>`),
  '<g clip-path="url(#UNIQUE)">',
  circle('line', IRIS, 52),
  from(2, path('thin', spokes)),
  circle('cover line', IRIS, 21),
  circle('dot', { x: 312, y: 126 }, 5),
  '</g>',
  path('line', `M450 170${LOWER}`),
  path('line', 'M150 170q-7 3 -13 9'),
  path('thin crease', 'M160 136C202 82 262 62 314 63C374 65 420 92 444 134', around({ x: 300, y: 170 })),
  path('cover low-lid', `${UPPER}Z`, `${lashFlip} stroke="none"`),
  `<g class="edge" ${lashFlip}>${path('lit', UPPER)}${path('line', lashes)}</g>`,
].join('');

/** The opening above the corners, and the lid once it has passed them. Together they follow the edge exactly. */
const steps = Array.from({ length: 21 }, (_, i) => i / 20);
const ease = (t: number): number => t * t * (3 - 2 * t);
const edgeAt = (shut: number): number => 1 - shut * (1 + FLAT);
const sampled = (part: string, scale: (edge: number) => number): Move => ({
  part,
  moments: [
    [0, { transform: `scaleY(${scale(1)})` }],
    ...steps.map((t) => [START + t * FALL, { transform: `scaleY(${scale(edgeAt(ease(t)))})` }] as [number, { transform: string }]),
    ...steps.slice(1).map((t) => [START + FALL + t * RISE, { transform: `scaleY(${scale(edgeAt(1 - ease(t)))})` }] as [number, { transform: string }]),
    [LOOP, { transform: `scaleY(${scale(1)})` }],
  ],
});
const edgeMoves: Move[] = [
  sampled('edge', (edge) => edge),
  sampled('opening', (edge) => Math.max(0, edge)),
  sampled('low-lid', (edge) => Math.min(0, edge)),
];

// ---- The same eye from the side, cut through the middle ----

const BALL: Point = { x: 310, y: 176 };
const SHUT = -58;
const lidEdge = 218;

const lashSide = (): string => {
  const a = polar(BALL, 110, lidEdge);
  return `M${a.x} ${a.y}q-14 2 -22 -7`;
};

const MUSCLE = 'M330 68C384 40 462 72 526 124C520 132 510 136 500 134C444 98 386 78 332 77Z';

const side = [
  circle('line', BALL, 90),
  // The clear bulge at the front, with the iris and the lens behind it.
  path('line', 'M236 125C214 146 214 206 236 227'),
  from(2, [
    path('thin', 'M236 125L243 156M236 227L243 196'),
    path('thin', 'M246 152C236 164 236 188 246 200C260 190 260 162 246 152Z'),
    path('thin', arc(BALL, 83, -128, 128)),
    path('line', 'M397 160C430 156 470 150 520 152M396 192C430 190 470 180 520 178'),
  ].join('')),
  // The lower lid, and the skin of the brow and the cheek.
  path('line', `${arc(BALL, 101, 146, 112)}${arc(BALL, 113, 112, 146, 'L')}Z`),
  path('line', 'M206 26C190 44 188 60 200 72C214 82 232 74 246 66'),
  path('line', 'M216 238C204 252 198 270 200 290'),
  // The lid slides over the ball. Its tendon runs back to the muscle that lifts it.
  '<defs><clipPath id="UNIQUE"><path d="M0 0H336V360H0Z"/></clipPath></defs>',
  `<g clip-path="url(#UNIQUE)"><g class="side-lid" ${around(BALL)}>`,
  path('cover lit', `${arc(BALL, 101, lidEdge, 256)}${arc(BALL, 113, 256, lidEdge, 'L')}Z`),
  path('lit', arc(BALL, 107, 256, 345)),
  path('line', lashSide()),
  '</g></g>',
  from(2, `<g class="pull" ${around({ x: 524, y: 130 })}>${path('cover', MUSCLE)}${path('lit glow', MUSCLE)}</g>`),
  from(2, path('film lit', arc({ x: 310, y: 176 }, 96, 156, 204))),
].join('');

const sideMoves: Move[] = [
  lid('side-lid', (shut) => ({ transform: `rotate(${shut * SHUT}deg)` })),
  lid('pull', (shut) => ({ transform: `scale(${1 + shut * 0.07}, ${1 - shut * 0.1})` })),
  {
    part: 'film',
    moments: [
      [0, { opacity: 0 }],
      [START + FALL, { opacity: 0 }],
      [START + FALL + RISE, { opacity: 1 }],
      [START + FALL + RISE + 900, { opacity: 0 }],
      [LOOP, { opacity: 0 }],
    ],
  },
];

// ---- What the brain does with it ----

/** Three lines on a paper that runs past at the same speed as the eye. */
const PAPER = { left: 330, right: 580, holds: 4600 };
const perMs = (PAPER.right - PAPER.left) / PAPER.holds;
const trace = (y: number, dip: number): string => {
  const blinks = [-2, -1, 0, 1].map((round) => {
    const x = PAPER.right + (START + round * LOOP) * perMs;
    return `H${x}L${x + FALL * perMs} ${y + dip}L${x + (FALL + RISE) * perMs} ${y}`;
  });
  return `M200 ${y}${blinks.join('')}H${PAPER.right + LOOP * perMs + 40}`;
};

const BRAIN = 'M84 126C78 84 118 40 174 40C230 40 267 82 265 128C264 148 250 158 236 158C214 161 200 153 186 157C170 163 150 170 131 160C121 154 119 143 108 141C96 140 86 137 84 126Z';
const BACK = 'M240 74C257 88 266 108 265 128C264 148 250 158 236 158C222 132 224 100 240 74Z';
const NERVE = 'M94 150C126 156 146 126 176 122C198 120 216 124 238 128';

const head = [
  path('line', 'M120 326C119 306 114 292 98 288C80 288 62 288 57 274C55 265 61 260 59 253C53 250 53 243 59 239C51 237 49 230 55 225C53 219 47 217 41 212C35 208 36 202 41 194C51 178 61 164 64 150C64 138 58 128 60 112C65 58 112 18 172 18C242 18 288 66 288 126C288 170 268 198 257 222C249 244 253 282 263 326'),
  path('line', BRAIN),
  from(2, [
    path('thin', 'M196 162C200 186 228 190 242 176C249 168 247 160 241 158M178 162C186 192 191 232 192 282M200 176C205 204 210 244 212 282'),
    path('thin', 'M100 112C112 100 122 112 132 100C140 88 128 78 138 66M156 44C150 62 168 68 160 84C156 94 166 102 176 96M196 44C190 58 206 64 202 80C198 94 212 98 216 86M116 134C130 126 142 134 154 122C166 112 182 116 190 106'),
    `<g class="signal">${path('glow', BACK)}${path('lit', BACK)}${path('lit', NERVE)}</g>`,
  ].join('')),
  // The eye, and light coming in.
  path('cover line', 'M94 150C88 142 78 140 71 142C67 147 67 153 71 158C78 160 88 158 94 150Z'),
  path('cover line tiny-lid', 'M94 150L68 140', around({ x: 94, y: 150 })),
  from(2, path('thin', 'M10 142H52M10 150H52M10 158H52')),
].join('');

const paper = from(2, [
  `<defs><clipPath id="UNIQUE"><path d="M${PAPER.left} 0H${PAPER.right}V360H${PAPER.left}Z"/></clipPath></defs>`,
  path('faint', [100, 180, 260].map((y) => `M${PAPER.left} ${y + 26}H${PAPER.right}`).join('')),
  `<g clip-path="url(#UNIQUE)"><g class="paper">${path('line', trace(90, 34))}${path('lit', trace(170, 24))}${path('line', trace(250, 0))}</g></g>`,
  path('thin', `M${PAPER.right} 64V286`),
].join(''));

export const blink = {
  'lid-falls': {
    shapes: front + time(0).shapes,
    labels: [
      { text: 'ring of muscle', x: 300, y: 290, lit: true },
      ...time(0).labels,
    ],
    loop: LOOP,
    still: START + 45,
    moves: [...edgeMoves, lid('ring', (shut) => ({ transform: `scale(${1 - shut * 0.04}, ${1 - shut * 0.07})` })), time(0).move],
  },
  'lid-rises': {
    shapes: side + time(1).shapes,
    labels: [
      { text: 'muscle that lifts', x: 496, y: 34, lit: true },
      { text: 'film of tears', x: 176, y: 176, align: 'end', lit: true },
      { text: 'nerve', x: 470, y: 206 },
      ...time(1).labels,
    ],
    loop: LOOP,
    still: START + FALL + RISE,
    moves: [...sideMoves, time(1).move],
  },
  'blink-hidden': {
    shapes: head + paper,
    labels: [
      { text: 'light on the eye', x: 330, y: 72, align: 'start' },
      { text: 'visual signals', x: 330, y: 152, align: 'start', lit: true },
      { text: 'what you notice', x: 330, y: 232, align: 'start' },
      { text: 'now', x: 580, y: 298 },
    ],
    loop: LOOP,
    still: START + FALL,
    moves: [
      lid('tiny-lid', (shut) => ({ transform: `rotate(${shut * -44}deg)` })),
      lid('signal', (shut) => ({ opacity: 1 - shut * 0.7 })),
      { part: 'paper', moments: [[0, { transform: 'translateX(0px)' }], [LOOP, { transform: `translateX(${-LOOP * perMs}px)` }]] },
    ],
  },
} satisfies Record<string, Picture>;
