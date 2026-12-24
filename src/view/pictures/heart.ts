import { around, chevron, flow, from, path, timeline, type Move, type Moment, type Picture } from './draw';

/**
 * A heart cut open from the front. As in every medical drawing you face the person, so the heart's
 * left side is on your right. One beat is 0.8 s: 0.3 s squeezing and 0.5 s refilling.
 */
const BEAT = 800;
const SQUEEZE = 300;

/** The blood in each chamber, and the lines around it, which stay open where the valves are. */
const RIGHT_ATRIUM = 'M198 224C186 216 177 202 175 182C173 154 184 130 196 122L222 119C231 119 239 122 245 130C255 152 257 186 254 208';
const LEFT_ATRIUM = 'M354 198C347 182 346 158 352 142C357 128 370 120 386 122C404 125 416 136 419 156C421 172 416 186 404 192';
const RIGHT_VENTRICLE = 'M198 224C214 268 262 312 334 325C322 296 306 262 301 236C299 214 308 192 320 168L290 156C284 180 272 198 254 208Z';
const LEFT_VENTRICLE = 'M326 204C321 218 325 252 339 286C347 306 360 323 377 326C393 318 404 284 406 246C408 224 407 206 404 192L354 198L350 190Z';
const RIGHT_LINES = 'M198 224C214 268 262 312 334 325C322 296 306 262 301 236C299 214 308 192 320 168M290 156C284 180 272 198 254 208';
const LEFT_LINES = 'M326 204C321 218 325 252 339 286C347 306 360 323 377 326C393 318 404 284 406 246C408 224 407 206 404 192M354 198L350 190';

/** The walls that close in on the lower chambers. Each one turns around the valve it is fastened to. */
const WALLS = [
  { part: 'wall-right', at: { x: 198, y: 224 }, turn: -9, edge: 'M198 224C214 268 262 312 334 325', back: 'L420 340L370 370L170 350L180 224Z', inside: 'right' },
  { part: 'wall-middle', at: { x: 326, y: 204 }, turn: -9, edge: 'M326 204C321 218 325 252 339 286C347 306 360 323 377 326', back: 'L420 326L370 370L270 330L300 204Z', inside: 'left' },
  { part: 'wall-left', at: { x: 404, y: 192 }, turn: 9, edge: 'M404 192C407 206 408 224 406 246C404 284 393 318 377 326', back: 'L340 326L380 370L450 330L440 192Z', inside: 'left' },
];

const vessels = (look: string): string => [
  // The aorta leaves the left side, passes behind the other great vessel and arches over the top.
  // Its three branches go to the head and the arms.
  path(`cover ${look}`, 'M280 40L273 12M292 40L286 10M303 38L303 8M315 38L316 8M330 42L336 12M341 46L349 16'),
  path(`cover ${look}`, 'M326 204C308 182 258 150 250 110C244 62 262 32 302 30C342 28 364 46 366 82L333 88C331 70 322 62 306 63C290 65 283 80 285 104C300 140 332 160 350 190'),
  // Two great veins bring blood back to the right side.
  path('line', 'M168 296V196M190 296V242M196 122V34M222 119V34'),
  // The vessel to the lungs, in front. Its right branch passes behind the aorta.
  path('line', 'M249 82H222M250 102H222M196 82H158M196 102H158'),
  path(`cover ${look}`, 'M290 156C296 134 299 118 310 104C320 92 336 86 354 84L418 76M421 103C392 105 370 107 354 114C336 122 327 142 320 168'),
  // Veins from the lungs.
  path('line', 'M417 134L454 124M421 148L457 139M420 168L460 166M414 182L460 180'),
].join('');

const OUTSIDE = 'M188 238C204 284 262 331 352 345C384 349 404 335 413 308C428 268 436 232 431 204C429 196 424 189 418 184';
const MUSCLE = `${OUTSIDE}L404 192L354 198L326 204L306 194L254 208L198 224Z`;
/** Muscle is hatched, the way a technical drawing marks a cut surface. */
const hatched = (d: string): string => path('cover', d) + from(2, path('hatched', d, 'style="fill:url(#UNIQUE)"'));

const valve = (part: string, d: string, x: number, y: number, lit: boolean): string =>
  path(`${part} ${lit ? 'lit' : 'line'}`, d, around({ x, y }));

interface Focus {
  valves?: boolean;
  out?: boolean;
  refill?: boolean;
}

function shapes({ valves = false, out = false, refill = false }: Focus): string {
  const lower = out || refill;
  return [
    '<defs><pattern id="UNIQUE" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="hatch" d="M0 0V7"/></pattern>',
    `<clipPath id="UNIQUE-right">${path('', RIGHT_VENTRICLE)}</clipPath><clipPath id="UNIQUE-left">${path('', LEFT_VENTRICLE)}</clipPath></defs>`,
    '<g transform="translate(30 4) scale(0.9)">',
    vessels(out ? 'lit' : 'line'),
    hatched(MUSCLE),
    path('line', OUTSIDE),
    // The outside of the thin-walled upper chambers.
    path('line', 'M196 114C172 122 163 152 166 184C167 206 176 226 188 238M418 184C430 170 430 140 414 124C398 110 366 108 350 122'),
    path('cover line', RIGHT_ATRIUM),
    path('cover line', LEFT_ATRIUM),
    [RIGHT_VENTRICLE, LEFT_VENTRICLE].map((d) => path('cover', d) + (lower ? path('glow', d) : '')).join(''),
    ...WALLS.map(({ part, at, edge, back, inside }) =>
      `<g clip-path="url(#UNIQUE-${inside})"><g class="${part}" ${around(at)}>${hatched(edge + back)}${path(lower ? 'lit' : 'line', edge)}</g></g>`),
    path(lower ? 'lit' : 'line', RIGHT_LINES + LEFT_LINES),
    from(2, [
      valve('swing-a', 'M198 224Q211 231 228.5 225', 198, 224, valves),
      valve('swing-b', 'M254 208Q246 220 228.5 225', 254, 208, valves),
      valve('swing-a', 'M354 198Q365 206 380 204', 354, 198, valves),
      valve('swing-b', 'M404 192Q396 203 380 204', 404, 192, valves),
      valve('gate-a', 'M290 156Q297 162 308 155', 290, 156, false),
      valve('gate-b', 'M320 168Q318 159 308 155', 320, 168, false),
      valve('gate-a', 'M326 204Q325 196 334 191', 326, 204, false),
      valve('gate-b', 'M350 190Q342 187 334 191', 350, 190, false),
    ].join('')),
    out ? from(2, [
      chevron('out-1 lit', 262, 128, -22), chevron('out-2 lit', 268, 66, 22), chevron('out-3 lit', 318, 45, 98),
      chevron('out-1 lit', 311, 132, 14), chevron('out-2 lit', 338, 104, 60), chevron('out-3 lit', 390, 94, 84),
      chevron('out-1 lit', 268, 222, 45), chevron('out-1 lit', 362, 240, -28),
    ].join('')) : '',
    refill ? from(2, [
      chevron('in-1 lit', 218, 186, 172), chevron('in-2 lit', 240, 238, 150), chevron('in-3 lit', 278, 280, 135),
      chevron('in-1 lit', 384, 164, 184), chevron('in-2 lit', 378, 230, 182), chevron('in-3 lit', 374, 288, 180),
      chevron('in-2 lit', 209, 82, 180), chevron('in-2 lit', 179, 266, 0),
      chevron('in-2 lit', 436, 141, -102), chevron('in-2 lit', 438, 168, -95),
    ].join('')) : '',
    valves ? from(2, [
      path('sound lit', 'M206 246A30 30 0 0 0 252 233M202 258A44 44 0 0 0 264 241', around({ x: 226, y: 216 })),
      path('sound lit', 'M356 224A30 30 0 0 0 402 218M354 238A44 44 0 0 0 407 231', around({ x: 379, y: 195 })),
    ].join('')) : '',
    '</g>',
  ].join('');
}

/** Turns from open to shut and back again. The upper valves are shut while the heart squeezes. */
const turns = (part: string, open: number, shutsAt: number, opensAt: number): Move => {
  const look = (degrees: number) => ({ transform: `rotate(${degrees}deg)` });
  const moments: Moment[] = shutsAt < opensAt
    ? [[0, look(open)], [shutsAt + 45, look(0)], [opensAt, look(0)], [opensAt + 70, look(open)], [BEAT, look(open)]]
    : [[0, look(0)], [opensAt, look(0)], [opensAt + 45, look(open)], [shutsAt - 40, look(open)], [shutsAt, look(0)], [BEAT, look(0)]];
  return { part, moments };
};

/** The walls close in quickly, stay for a moment, and give way fast at first, then slower. */
const squeezes: Move[] = WALLS.map(({ part, turn }) => ({
  part,
  moments: [
    [0, { transform: 'rotate(0deg)' }],
    [40, { transform: 'rotate(0deg)', easing: 'ease-in-out' }],
    [SQUEEZE, { transform: `rotate(${turn}deg)` }],
    [350, { transform: `rotate(${turn}deg)`, easing: 'cubic-bezier(0.2, 0.7, 0.5, 1)' }],
    [BEAT, { transform: 'rotate(0deg)' }],
  ],
}));

const timeFor = (phase?: 0 | 1) => timeline({ x: 100, y: 334 }, 400, [
  { ms: SQUEEZE, text: '0.3 s squeezing', lit: phase === 0 },
  { ms: BEAT - SQUEEZE, text: '0.5 s refilling', lit: phase === 1 },
], BEAT);

const beating: Move[] = [
  ...squeezes,
  turns('swing-a', 58, 0, 350),
  turns('swing-b', -58, 0, 350),
  turns('gate-a', -48, SQUEEZE, 45),
  turns('gate-b', 48, SQUEEZE, 45),
  timeFor().move,
];

export const heart = {
  'heart-valves': {
    shapes: shapes({ valves: true }) + from(3, path('thin', 'M152 206H203M434 177H398')) + timeFor().shapes,
    labels: [
      { text: 'valve', x: 146, y: 206, align: 'end', lit: true },
      { text: 'valve', x: 440, y: 177, align: 'start', lit: true },
      { text: 'upper chambers', x: 440, y: 97, align: 'start' },
      { text: 'lower chambers', x: 440, y: 250, align: 'start' },
      ...timeFor().labels,
    ],
    loop: BEAT,
    still: 100,
    moves: [...beating, {
      part: 'sound',
      moments: [
        [0, { transform: 'scale(0.7)', opacity: 0 }],
        [45, { transform: 'scale(0.8)', opacity: 1 }],
        [190, { transform: 'scale(1.1)', opacity: 0 }],
        [BEAT, { transform: 'scale(1.1)', opacity: 0 }],
      ],
    }],
  },
  'heart-pushes': {
    shapes: shapes({ out: true }) + timeFor(0).shapes,
    labels: [
      { text: 'to the body', x: 350, y: 18, align: 'start', lit: true },
      { text: 'to the lungs', x: 420, y: 84, align: 'start', lit: true },
      { text: 'right side', x: 150, y: 270, align: 'end' },
      { text: 'left side', x: 440, y: 250, align: 'start' },
      ...timeFor(0).labels,
    ],
    loop: BEAT,
    still: 190,
    moves: [...beating, flow('out-1', 45, 200, BEAT, 16), flow('out-2', 90, 250, BEAT, 16), flow('out-3', 140, 300, BEAT, 16)],
  },
  'heart-refills': {
    shapes: shapes({ refill: true }) + timeFor(1).shapes,
    labels: [
      { text: 'from the body', x: 140, y: 60, align: 'end' },
      { text: 'from the lungs', x: 446, y: 134, align: 'start' },
      { text: 'right side', x: 150, y: 270, align: 'end' },
      { text: 'left side', x: 440, y: 250, align: 'start' },
      ...timeFor(1).labels,
    ],
    loop: BEAT,
    still: 560,
    moves: [...beating, flow('in-1', 350, 600, BEAT, 16), flow('in-2', 420, 690, BEAT, 16), flow('in-3', 500, 780, BEAT, 16)],
  },
} satisfies Record<string, Picture>;
