import { arc, around, circle, from, path, timeline, type Move, type Picture, type Point } from './draw';

/**
 * Light. Inside a room it is faster than any screen can show, so there it is slowed down, and the drawing
 * says how much. Between the Earth and the Moon nothing has to be changed: the distance and the sizes are
 * to scale, and the light moves at its true speed.
 */

/** A part of a circle around a lamp, filled with light. */
const beam = (centre: Point, radius: number, half: number): string => `${arc(centre, radius, -half, half)}L${centre.x} ${centre.y}Z`;

const spreads = (part: string, start: number, end: number, loop: number, gone: number): Move => ({
  part,
  moments: [
    ...(start > 0 ? [[0, { transform: 'scale(0)', opacity: 0 }]] as Move['moments'] : []),
    [start, { transform: 'scale(0)', opacity: 1 }],
    [end, { transform: 'scale(1)', opacity: 1 }],
    [gone, { transform: 'scale(1)', opacity: 0 }],
    [loop, { transform: 'scale(1)', opacity: 0 }],
  ],
});

// ---- Leaving the lamp: one nanosecond, a billion times slower ----

const BULB: Point = { x: 84, y: 138 };
const CM = 14;
const RULER = { x: BULB.x, y: 238, cm: 30 };
const NANOSECOND = 1000;
/** The light goes on past the end of the ruler, at the same speed. */
const FURTHER = 1.12;
const LAMP_LOOP = 2800;

const ruler = (): string => {
  const { x, y, cm } = RULER;
  const right = x + cm * CM;
  const ticks = Array.from({ length: cm + 1 }, (_, i) => `M${x + i * CM} ${y}v${i % 10 === 0 ? 20 : i % 5 === 0 ? 14 : 8}`).join('');
  return path('line', `M${x} ${y}H${right}V${y + 38}H${x}Z`) + from(2, path('thin', ticks));
};

const lamp: Picture = {
  shapes: [
    `<g class="spread" ${around(BULB)}>${path('glow', beam(BULB, 30 * CM * FURTHER, 13))}${path('lit', arc(BULB, 30 * CM * FURTHER, -13, 13))}</g>`,
    // The bulb, lying on its side.
    path('cover line', 'M62 123C68 110 76 106 86 106C104 106 118 120 118 138C118 156 104 170 86 170C76 170 68 166 62 153Z'),
    path('line', 'M62 123H40V153H62M40 129H30V147H40'),
    from(2, path('thin', 'M46 123V153M52 123V153M58 123V153M62 132L84 128M62 144L84 148') + path('lit', 'M84 128L90 132L84 136L90 140L84 144L84 148')),
    ruler(),
    from(3, path('thin', `M${BULB.x} 178V226M${BULB.x + 30 * CM} 40V226`)),
  ].join(''),
  labels: [
    ...[0, 10, 20].map((cm) => ({ text: String(cm), x: RULER.x + cm * CM + 5, y: RULER.y + 27, align: 'start' as const })),
    { text: '30 cm', x: RULER.x + 30 * CM - 5, y: RULER.y + 27, align: 'end' },
    { text: '1 ns', x: BULB.x + 30 * CM, y: 28, lit: true },
    { text: '1,000,000,000× slower', x: 300, y: 306, from: 2, lit: true },
    { text: 'true speed: too fast for any screen', x: 300, y: 328 },
  ],
  loop: LAMP_LOOP,
  still: NANOSECOND,
  moves: [spreads('spread', 0, NANOSECOND * FURTHER, LAMP_LOOP, NANOSECOND * FURTHER + 900)],
  movesFrom: 2,
};

// ---- Reaching the wall: a room five metres wide, a hundred million times slower ----

const METRE = 100;
const ROOM = { left: 40, right: 560, top: 40, floor: 270 };
const FLAME: Point = { x: ROOM.right - 5 * METRE, y: 104 };
const EYE: Point = { x: 142, y: 114 };
const SLOWER = 1e8;
const SPEED = 299_792_458;
const travel = (units: number): number => (units / METRE / SPEED) * SLOWER * 1000;
const THERE = travel(5 * METRE);
const BACK = travel(ROOM.right - EYE.x);
const ROOM_LOOP = 4200;

const PERSON = 'M134 118C134 108 141 103 149 105C156 107 158 113 157 119L160 125L156 127C157 132 155 135 149 134L148 142C158 146 162 156 162 172L160 210L156 212L155 284H164M134 118C133 126 136 132 138 136L137 142C128 147 125 158 125 174L127 212L131 214L130 284H139L143 222L147 284';

const roomTime = timeline({ x: 160, y: 326 }, 280, [
  { ms: THERE, text: '17 ns there', lit: true },
  { ms: BACK, text: '14 ns back' },
], ROOM_LOOP);

const wall: Picture = {
  shapes: [
    `<defs><clipPath id="UNIQUE"><path d="M${ROOM.left} ${ROOM.top}H${ROOM.right}V${ROOM.floor}H${ROOM.left}Z"/></clipPath></defs>`,
    path('line', `M${ROOM.left} ${ROOM.top}H${ROOM.right}V${ROOM.floor}H${ROOM.left}Z`),
    '<g clip-path="url(#UNIQUE)">',
    `<g class="there" ${around(FLAME)}>${path('lit', arc(FLAME, 5 * METRE, -34, 34))}${path('fine lit', arc(FLAME, 5 * METRE - 14, -34, 34) + arc(FLAME, 5 * METRE - 28, -34, 34))}</g>`,
    `<g class="back" ${around({ x: ROOM.right, y: EYE.y })}>${path('line', arc({ x: ROOM.right, y: EYE.y }, ROOM.right - EYE.x, 152, 208))}${path('thin', arc({ x: ROOM.right, y: EYE.y }, ROOM.right - EYE.x - 14, 152, 208))}</g>`,
    '</g>',
    // A standing lamp, somebody looking, and a picture on the far wall.
    path('cover line', `M${FLAME.x - 9} 92H${FLAME.x + 9}L${FLAME.x + 16} 116H${FLAME.x - 16}Z`),
    path('line', `M${FLAME.x} 116V${ROOM.floor}M${FLAME.x - 12} ${ROOM.floor}H${FLAME.x + 12}`),
    `<g transform="translate(0 -14)">${path('cover line', PERSON)}${from(2, path('thin', 'M150 118H155M146 150L150 184L158 196'))}</g>`,
    path('line', `M${ROOM.right} 82H${ROOM.right - 7}V146H${ROOM.right}`),
    from(3, path('thin', `M${FLAME.x} 286H264M356 286H${ROOM.right}M${FLAME.x} 281V291M${ROOM.right} 281V291`)),
    roomTime.shapes,
  ].join(''),
  labels: [
    { text: '100,000,000× slower', x: 300, y: 22, from: 2, lit: true },
    { text: '5 metres', x: 310, y: 286 },
    ...roomTime.labels,
  ],
  loop: ROOM_LOOP,
  still: THERE * 0.62,
  moves: [
    spreads('there', 0, THERE, ROOM_LOOP, THERE + 120),
    spreads('back', THERE, THERE + BACK, ROOM_LOOP, THERE + BACK + 200),
    roomTime.move,
  ],
  movesFrom: 2,
};

// ---- The full second: true speed and true scale ----

const KM = 500 / 384_400;
const EARTH: Point = { x: 50, y: 236 };
const RADIUS = { earth: 6371 * KM, moon: 1737 * KM };
const MOON: Point = { x: EARTH.x + 384_400 * KM, y: EARTH.y };
const START = 300;
const SPACE_LOOP = 3200;
const leaves = EARTH.x + RADIUS.earth;
const arrives = MOON.x - RADIUS.moon;
const TO_MOON = ((arrives - leaves) / KM / 299_792.458) * 1000;
const afterSecond = leaves + 299_792.458 * KM;

/** Once around the Earth is 40,075 km. */
const LAP = (40_075 / 299_792.458) * 1000;
const LAPS = Array.from({ length: 8 }, (_, i) => ({ part: `lap-${i}`, centre: { x: 76 + i * 64, y: 130 }, starts: START + i * LAP }));

const globes = LAPS.map(({ part, centre }, i) => {
  const orbit = arc(centre, 26, -180, i === 7 ? 0 : 179.9);
  const { x, y } = centre;
  return [
    circle('thin', centre, 18),
    from(2, path('thin', `M${x - 18} ${y}A18 5 0 0 0 ${x + 18} ${y}M${x} ${y - 18}A7 18 0 0 0 ${x} ${y + 18}A7 18 0 0 0 ${x} ${y - 18}`)),
    path('faint', orbit),
    path(`${part} lit`, orbit),
  ].join('');
}).join('');

const second: Picture = {
  shapes: [
    from(2, globes),
    path('thin', `M${leaves} ${EARTH.y}H${arrives}`),
    from(2, path('thin', `M${afterSecond} ${EARTH.y - 14}V${EARTH.y + 14}`)),
    circle('cover line', EARTH, RADIUS.earth),
    circle('cover line', MOON, RADIUS.moon),
    path('trail lit', `M${leaves} ${EARTH.y}H${arrives}`, around({ x: leaves, y: EARTH.y })),
    `<g class="pulse">${path('lit pulse-line', `M${leaves} ${EARTH.y}h-1`)}</g>`,
  ].join(''),
  labels: [
    { text: 'Earth', x: EARTH.x, y: EARTH.y + 26 },
    { text: 'Moon', x: MOON.x, y: EARTH.y + 26 },
    { text: 'one second', x: afterSecond, y: EARTH.y + 26, lit: true },
    { text: '7½ times around the Earth', x: 300, y: 78 },
    { text: 'true speed, true scale', x: 300, y: 304, from: 2, lit: true },
  ],
  loop: SPACE_LOOP,
  still: START + 1000,
  moves: [
    {
      part: 'pulse',
      moments: [
        [0, { transform: 'translateX(0px)', opacity: 0 }],
        [START, { transform: 'translateX(0px)', opacity: 1 }],
        [START + TO_MOON, { transform: `translateX(${arrives - leaves}px)`, opacity: 1 }],
        [START + TO_MOON + 300, { transform: `translateX(${arrives - leaves}px)`, opacity: 0 }],
        [SPACE_LOOP, { transform: `translateX(${arrives - leaves}px)`, opacity: 0 }],
      ],
    },
    {
      part: 'trail',
      moments: [
        [0, { transform: 'scaleX(0)', opacity: 1 }],
        [START, { transform: 'scaleX(0)', opacity: 1 }],
        [START + TO_MOON, { transform: 'scaleX(1)', opacity: 1 }],
        [SPACE_LOOP - 400, { transform: 'scaleX(1)', opacity: 1 }],
        [SPACE_LOOP, { transform: 'scaleX(1)', opacity: 0 }],
      ],
    },
    // One lap after the other, each at the moment the light really finishes it. The last is half a lap.
    ...LAPS.map(({ part, starts }, i): Move => ({
      part,
      moments: [
        [0, { opacity: 0 }],
        [starts, { opacity: 0 }],
        [starts + (i === 7 ? LAP / 2 : LAP), { opacity: 1 }],
        [SPACE_LOOP - 400, { opacity: 1 }],
        [SPACE_LOOP, { opacity: 0 }],
      ],
    })),
  ],
};

export const light = { 'light-lamp': lamp, 'light-wall': wall, 'light-second': second } satisfies Record<string, Picture>;

