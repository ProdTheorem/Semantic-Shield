import { chevron, circle, from, oneFrame, path, polar, timeline, type Move, type Moment, type Picture, type Point } from './draw';

/**
 * A camera flash. The real one is over in 0.001 s, shorter than one frame of any screen, so at true speed
 * it shows for a single frame, small and faint: a drawing must never flash in someone's face.
 */

/** A glass tube with a metal contact in each end. `length` is that of the glass. */
const tube = ({ x, y }: Point, length: number, radius: number, look = 'line'): string => [
  path(`cover ${look}`, `M${x + radius} ${y - radius}H${x + length - radius}A${radius} ${radius} 0 0 1 ${x + length - radius} ${y + radius}H${x + radius}A${radius} ${radius} 0 0 1 ${x + radius} ${y - radius}Z`),
  path(look, `M${x - radius * 0.7} ${y}H${x + radius * 0.8}M${x + length - radius * 0.8} ${y}H${x + length + radius * 0.7}`),
  path(look, `M${x + radius * 0.8} ${y - radius * 0.45}V${y + radius * 0.45}M${x + length - radius * 0.8} ${y - radius * 0.45}V${y + radius * 0.45}`),
].join('');

const rays = (centre: Point, near: number, far: number, angles: number[]): string => angles.map((angle) => {
  const a = polar(centre, near, angle);
  const b = polar(centre, far, angle);
  return `M${a.x} ${a.y}L${b.x} ${b.y}`;
}).join('');

// ---- Energy waits: three seconds to fill, one instant to empty ----

const FILL = 3000;
const CHARGE_LOOP = 5000;
const RELEASE = 3500;
const PLATE = { left: 226, right: 354, top: 118, bottom: 206 };
const CHARGES = 8;

const charges = (y: number, sign: string): string => Array.from({ length: CHARGES }, (_, i) =>
  `<g transform="translate(${PLATE.left + 8 + i * 16} ${y})">${path(`charge-${i} lit`, sign)}</g>`).join('');

/** Fast at first and slower as it fills up, like a real one. */
const charging: Move[] = Array.from({ length: CHARGES }, (_, i): Move => {
  const at = (-Math.log(1 - (i + 0.5) / (CHARGES + 0.6)) / 2.9) * FILL;
  return {
    part: `charge-${i}`,
    moments: [
      [0, { opacity: 0 }], [at, { opacity: 0 }], [at + 160, { opacity: 1 }],
      [RELEASE, { opacity: 1, easing: 'step-end' }], [RELEASE + 1, { opacity: 0 }], [CHARGE_LOOP, { opacity: 0 }],
    ],
  };
});

const fill = timeline({ x: 130, y: 326 }, 260, [{ ms: FILL, text: '3 s to fill', lit: true }], CHARGE_LOOP);

const charge: Picture = {
  shapes: [
    path('line', 'M90 112V72H470V136M290 72V118M90 212V252H470V188M290 206V252'),
    // The battery.
    path('cover line', 'M68 124H112V212H68ZM82 124V116H98V124'),
    from(2, path('thin', 'M68 148H112M84 136H96M90 130V142M84 200H96')),
    // The two plates of the capacitor.
    path('solid', `M${PLATE.left} ${PLATE.top}H${PLATE.right}V${PLATE.top + 7}H${PLATE.left}ZM${PLATE.left} ${PLATE.bottom - 7}H${PLATE.right}V${PLATE.bottom}H${PLATE.left}Z`),
    from(2, charges(PLATE.top + 19, 'M-4 0H4M0 -4V4') + charges(PLATE.bottom - 19, 'M-4 0H4')),
    from(2, [170, 210].map((x) => chevron('moves-in lit', x, 72, 90, 6)).join('')),
    // The tube stands upright here.
    `<g transform="translate(470 162) rotate(90)">${tube({ x: -36, y: 0 }, 72, 15)}<g class="flash">${path('glow', 'M-24 -13H24A13 13 0 0 1 24 13H-24A13 13 0 0 1 -24 -13Z')}${path('lit', 'M-24 0L-10 -4L2 4L12 -3L24 0')}</g></g>`,
    `<g class="flash">${path('lit', rays({ x: 470, y: 162 }, 28, 44, [-40, -20, 0, 20, 40]))}</g>`,
    fill.shapes,
  ].join(''),
  labels: [
    { text: 'battery', x: 90, y: 272 },
    { text: 'capacitor', x: 290, y: 272, lit: true },
    { text: 'flash tube', x: 470, y: 272 },
    ...fill.labels,
    { text: '0.001 s to empty', x: 408, y: 326, align: 'start' },
  ],
  loop: CHARGE_LOOP,
  still: 3200,
  moves: [
    ...charging,
    { part: 'moves-in', moments: [0, 600, 1200, 1800, 2400].flatMap((start): Moment[] => [
      [start, { transform: 'translateY(8px)', opacity: 0 }],
      [start + 250, { transform: 'translateY(0px)', opacity: 1 }],
      [start + 599, { transform: 'translateY(-10px)', opacity: 0 }],
    ]).concat([[CHARGE_LOOP, { transform: 'translateY(-10px)', opacity: 0 }]]) },
    oneFrame('flash', RELEASE, CHARGE_LOOP),
    fill.move,
  ],
};

// ---- The gas lights up: a thousand times slower ----

const TUBE_LOOP = 4000;
const STRIKE = 900;
const GAS = { x: 80, y: 190, length: 440, radius: 44 };

const atoms = Array.from({ length: 26 }, (_, i) => ({
  x: 128 + i * 13.8,
  y: 160 + ((i * 0.618 + 0.3) % 1) * 60,
}));
const streamer = 'M116 190L148 182L172 196L204 186L232 199L262 184L296 194L326 181L356 196L388 186L420 198L452 184L484 190';

const gas: Picture = {
  shapes: [
    tube(GAS, GAS.length, GAS.radius),
    // The wire around the glass that starts it all.
    from(2, path('thin', Array.from({ length: 9 }, (_, i) => `M${142 + i * 38} 146Q${154 + i * 38} 190 ${158 + i * 38} 234`).join(''))),
    from(2, atoms.map((atom) => circle('thin', atom, 3.5)).join('')),
    `<g class="shines">${from(2, atoms.map((atom) => circle('solid', atom, 3.5)).join(''))}${path('glow', 'M124 148H476A42 42 0 0 1 476 232H124A42 42 0 0 1 124 148Z')}</g>`,
    path('spark lit', streamer, 'style="transform-origin:116px 190px"'),
    from(2, `<g class="light-up">${path('lit', Array.from({ length: 9 }, (_, i) => `M${140 + i * 40} 132V112`).join(''))}</g><g class="light-down">${path('lit', Array.from({ length: 9 }, (_, i) => `M${140 + i * 40} 248V268`).join(''))}</g>`),
    // The same tube at its true speed.
    from(2, `${tube({ x: 48, y: 50 }, 70, 9)}<g class="flash">${path('glow', 'M57 42H109A8 8 0 0 1 109 58H57A8 8 0 0 1 57 42Z')}${path('lit', 'M58 50H108')}</g>`),
  ].join(''),
  labels: [
    { text: 'true speed: one frame', x: 134, y: 50, align: 'start', from: 2 },
    { text: '1,000× slower', x: 300, y: 306, from: 2, lit: true },
    { text: 'xenon gas', x: 300, y: 90 },
  ],
  loop: TUBE_LOOP,
  still: STRIKE + 260,
  moves: [
    { part: 'spark', moments: [
      [0, { transform: 'scaleX(0)', opacity: 0 }], [STRIKE, { transform: 'scaleX(0)', opacity: 0 }],
      [STRIKE + 80, { transform: 'scaleX(0.5)', opacity: 1 }],
      [STRIKE + 160, { transform: 'scaleX(1)', opacity: 1 }], [STRIKE + 1000, { transform: 'scaleX(1)', opacity: 0 }],
      [TUBE_LOOP, { transform: 'scaleX(1)', opacity: 0 }],
    ] },
    { part: 'shines', moments: [
      [0, { opacity: 0 }], [STRIKE + 100, { opacity: 0 }], [STRIKE + 300, { opacity: 1 }],
      [STRIKE + 1000, { opacity: 0 }], [TUBE_LOOP, { opacity: 0 }],
    ] },
    ...([['light-up', -1], ['light-down', 1]] as const).map(([part, way]): Move => ({ part, moments: [
      [0, { transform: 'translateY(0px)', opacity: 0 }], [STRIKE + 140, { transform: 'translateY(0px)', opacity: 0 }],
      [STRIKE + 320, { transform: `translateY(${way * 4}px)`, opacity: 1 }], [STRIKE + 1000, { transform: `translateY(${way * 16}px)`, opacity: 0 }],
      [TUBE_LOOP, { transform: `translateY(${way * 16}px)`, opacity: 0 }],
    ] })),
    oneFrame('flash', STRIKE, TUBE_LOOP),
  ],
  movesFrom: 2,
};

// ---- Motion freezes: drops at their true speed, and the photo ----

const FREEZE_LOOP = 3600;
/** The drops fall 20 cm. From rest that takes the square root of 2 x 0.2 m / 9.81 m/s2, which is 0.2 s. */
const HEIGHT = 190;
const FALLS = 202;
const FIRST = 700;
const SECOND = FIRST + 100;
const SHOT = FIRST + FALLS + 24;
const WATER = 262;

const DROP = 'M0 -9C3 -3 7 1 7 6A7 7 0 0 1 -7 6C-7 1 -3 -3 0 -9Z';
const falls = (part: string, start: number): Move => {
  const top = { transform: 'translateY(0px)' };
  const bottom = `translateY(${HEIGHT}px)`;
  return { part, moments: [
    [0, { ...top, opacity: 1 }],
    // Exactly the curve of a free fall.
    [start, { ...top, opacity: 1, easing: 'cubic-bezier(0.333, 0, 0.667, 0.333)' }],
    [start + FALLS, { transform: bottom, opacity: 1, easing: 'step-end' }],
    [start + FALLS + 1, { transform: bottom, opacity: 0 }],
    [FREEZE_LOOP - 500, { ...top, opacity: 0 }],
    [FREEZE_LOOP, { ...top, opacity: 1 }],
  ] };
};

/** The crown a drop throws up, seen a little from above. */
const crown = (centre: Point): string => {
  const at = (angle: number, rx: number, ry: number, up: number): string => {
    const radians = (angle * Math.PI) / 180;
    return `${(centre.x + rx * Math.cos(radians)).toFixed(1)} ${(centre.y + ry * Math.sin(radians) - up).toFixed(1)}`;
  };
  const spikes = 11;
  const step = 360 / spikes;
  let rim = `M${at(0, 38, 10, 24)}`;
  let beads = '';
  for (let i = 0; i < spikes; i++) {
    const angle = i * step;
    rim += `Q${at(angle + step * 0.42, 39, 10.5, 23)} ${at(angle + step / 2, 45, 12, 42)}Q${at(angle + step * 0.58, 39, 10.5, 23)} ${at(angle + step, 38, 10, 24)}`;
    const [x = 0, y = 0] = at(angle + step / 2, 47, 13, 49).split(' ').map(Number);
    beads += circle('line', { x, y }, 2.4);
  }
  return [
    path('line', `M${at(180, 30, 8, 0)}Q${at(180, 31, 8, 14)} ${at(180, 38, 10, 24)}M${at(0, 30, 8, 0)}Q${at(0, 31, 8, 14)} ${at(0, 38, 10, 24)}`),
    path('line', rim) + beads,
    `<ellipse class="line" cx="${centre.x}" cy="${centre.y}" rx="30" ry="8"/><ellipse class="thin" cx="${centre.x}" cy="${centre.y}" rx="58" ry="14"/><ellipse class="thin" cx="${centre.x}" cy="${centre.y}" rx="84" ry="20"/>`,
  ].join('');
};

const tap = (x: number, y: number): string => path('line', `M${x - 9} ${y - 34}V${y - 14}L${x - 4} ${y - 4}H${x + 4}L${x + 9} ${y - 14}V${y - 34}`);
/** How far the second drop has come when the flash goes off. */
const caught = HEIGHT * ((SHOT - SECOND) / FALLS) ** 2;

const freeze: Picture = {
  shapes: [
    tap(146, 66),
    path('line', `M56 ${WATER}H236`),
    `<g transform="translate(146 72)">${path('drop-1 cover lit', DROP)}${path('drop-2 cover lit', DROP)}</g>`,
    `<g class="ripple" style="transform-origin:146px ${WATER}px"><ellipse class="thin" cx="146" cy="${WATER}" rx="60" ry="13"/><ellipse class="thin" cx="146" cy="${WATER}" rx="36" ry="8"/></g>`,
    from(3, path('thin', `M66 72V${WATER}M61 72H71`)),
    // The flash, aimed at the drops.
    path('line', 'M262 78L294 66L306 98L274 110ZM281 107L292 136L308 130L297 102M296 134L298 141L306 138L304 131'),
    `<g class="flash">${path('lit', rays({ x: 284, y: 88 }, 32, 52, [138, 152, 166, 180]))}</g>`,
    // The photo.
    path('thin', 'M340 60V44H356M564 44H580V60M580 270V286H564M356 286H340V270'),
    `<g class="photo">${tap(460, 66)}<g transform="translate(460 ${72 + caught})">${path('lit glow', DROP)}${path('thin', 'M-3 6a3 3 0 0 0 3 3')}</g>${crown({ x: 460, y: WATER - 8 })}</g>`,
  ].join(''),
  labels: [
    { text: 'true speed', x: 146, y: 306, from: 2 },
    { text: 'falls in 0.2 s', x: 146, y: 326 },
    { text: '20 cm', x: 74, y: 168, align: 'start' },
    { text: 'what the camera sees', x: 460, y: 306, from: 2, lit: true },
  ],
  loop: FREEZE_LOOP,
  still: 1500,
  moves: [
    falls('drop-1', FIRST),
    falls('drop-2', SECOND),
    oneFrame('flash', SHOT, FREEZE_LOOP),
    { part: 'ripple', moments: [
      [0, { transform: 'scale(0.1)', opacity: 0 }],
      [FIRST + FALLS, { transform: 'scale(0.1)', opacity: 0 }],
      [FIRST + FALLS + 60, { transform: 'scale(0.3)', opacity: 1, easing: 'ease-out' }],
      [FIRST + FALLS + 900, { transform: 'scale(1.3)', opacity: 0 }],
      [FREEZE_LOOP, { transform: 'scale(1.3)', opacity: 0 }],
    ] },
    { part: 'photo', moments: [
      [0, { opacity: 0 }], [SHOT, { opacity: 0 }], [SHOT + 120, { opacity: 1 }],
      [FREEZE_LOOP - 600, { opacity: 1 }], [FREEZE_LOOP - 100, { opacity: 0 }], [FREEZE_LOOP, { opacity: 0 }],
    ] },
  ],
};

export const flash = { 'flash-charge': charge, 'flash-tube': gas, 'flash-freeze': freeze } satisfies Record<string, Picture>;

