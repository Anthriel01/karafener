import names from '../strings/tr/levels';
import type { BlockerDef, LevelDef } from '../../sim/contracts/level';

const start = { x: 13, z: 19.5 };
const ridge = { x: 0, z: 7, w: 26, d: 6 };
// Stagger the two banks. The middle crossing is short but leaves you in the watchman's path.
const banks = [
  { z: 2, lanes: [3, 10, 19], from: 0, to: 1.15 },
  { z: 13, lanes: [1, 12, 21], from: 1.15, to: 0 },
];
const ramps = banks.flatMap(({ z, lanes, from, to }) => lanes.map(x => ({
  kind: 'ramp' as const, rect: { x, z, w: 4, d: 5 }, axis: 'z' as const, from, to,
})));
const basins = banks.flatMap(({ z, lanes }) => [...lanes, 26].map((end, i) => {
  const x = i ? lanes[i - 1]! + 4 : 0;
  return { x, z, w: end - x, d: 5 };
}));
const rails: BlockerDef[] = [
  ...ramps.flatMap(({ rect }) => [rect.x, rect.x + 3.76].map(x => ({
    skin: 'salt/rail', height: 'low' as const, rect: { x, z: rect.z, w: 0.24, d: 5 },
  }))),
  ...basins.map(({ x, z, w }) => ({
    skin: 'salt/rail', height: 'low' as const, rect: { x, z: z === 2 ? 7 : 12.76, w, d: 0.24 },
  })),
];

export default {
  id: 'tuz-setler', name: names['level.tuz-setler.name'][0], theme: 'saltworks', size: { w: 26, d: 21 },
  terrain: [{ kind: 'platform', rect: ridge, y: 1.15 }, ...ramps],
  floors: [
    { asset: 'floor/salt', rect: ridge },
    ...ramps.map(({ rect }) => ({ asset: 'floor/wood', rect })),
    ...basins.map(rect => ({ asset: 'floor/salt', rect })),
    { asset: 'floor/stone', rect: { x: 0, z: 0, w: 26, d: 2 } },
    { asset: 'floor/stone', rect: { x: 0, z: 18, w: 26, d: 3 } },
  ],
  blockers: [
    ...rails,
    { skin: 'salt/shed', height: 'high', rect: { x: 0, z: 0, w: 2.95, d: 4 } },
    { skin: 'salt/heap', height: 'high', rect: { x: 7.1, z: 2.5, w: 2.8, d: 3.3 } },
    { skin: 'salt/sluice', height: 'high', rect: { x: 14, z: 5.9, w: 5, d: 0.65 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 15, z: 2.25, w: 2.95, d: 1.7 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 23.3, z: 3.5, w: 2.65, d: 3.45 } },
    // Leave z=9..11 clear for the whole length. No high cover on the salt bed.
    { skin: 'salt/heap', height: 'low', rect: { x: 0.1, z: 7.4, w: 2.7, d: 1.5 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 6.5, z: 11.48, w: 2.9, d: 1.1 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 14.7, z: 7.4, w: 3.5, d: 1.5 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 18.5, z: 11.35, w: 2.25, d: 1.3 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 24.8, z: 7.45, w: 1.18, d: 1.5 } },
    { skin: 'salt/sluice', height: 'high', rect: { x: 5.05, z: 13.45, w: 4.8, d: 0.75 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 6.2, z: 15.2, w: 3.95, d: 2.5 } },
    { skin: 'goods/crates', height: 'high', rect: { x: 10.65, z: 15.35, w: 1.28, d: 2.5 } },
    { skin: 'salt/heap', height: 'high', rect: { x: 16.5, z: 13.35, w: 4.35, d: 2.96 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 17.6, z: 17, w: 3.36, d: 1.63 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 2.4, z: 20, w: 3.85, d: 1 } },
  ],
  props: [
    { asset: 'spade', pos: { x: 14.55, z: 8.05 }, rot: -0.7 }, { asset: 'pail', pos: { x: 17.6, z: 8.99 } },
    { asset: 'rope', pos: { x: 7.8, z: 11.92 }, y: 0.97, scale: 0.69 },
    { asset: 'sack', pos: { x: 5.85, z: 16.1 } }, { asset: 'pail', pos: { x: 19.8, z: 16.57 } },
    { asset: 'chain', pos: { x: 17.65, z: 5.48 }, scale: 0.75 },
  ],
  lamps: [
    { id: 'bati', type: 'wall-lamp', pos: { x: 4.75, z: 8.55 }, keeper: 'batili' },
    { id: 'dogu', type: 'street-lamp', pos: { x: 22.7, z: 10.6 }, keeper: 'dogulu' },
  ],
  curfew: { bellAtMs: 56000 },
  screens: [
    { id: 'iskarta', kind: 'perde', rect: { x: 16.28, z: 13.25, w: 0.18, d: 4.3 } },
    { id: 'kurutma', kind: 'perde', rect: { x: 14.55, z: 11.35, w: 3.75, d: 0.18 } },
  ],
  spawns: [
    { id: 'elde', def: 'fenerci', pos: { x: 11, z: 10 }, facing: 1.57, patrol: [
      { pos: { x: 17.8, z: 10 }, waitMs: 1200, look: 0 },
      { pos: { x: 21.45, z: 9.35 }, waitMs: 900, look: Math.PI },
      { pos: { x: 13, z: 9.8 }, waitMs: 1900, look: 0 },
      { pos: { x: 6.35, z: 10 }, waitMs: 1300, look: 0 },
    ] },
    { id: 'batili', def: 'bekci', pos: { x: 4.3, z: 4.4 }, facing: 0, patrol: [
      { pos: { x: 4.3, z: 4.4 }, waitMs: 2450, look: 0 },
      { pos: { x: 4.65, z: 1.1 }, waitMs: 950, look: 1.57 },
      { pos: { x: 9.7, z: 1.1 }, waitMs: 1850, look: -1.57 },
      { pos: { x: 4.65, z: 1.1 }, waitMs: 650, look: 0 },
    ] },
    { id: 'dogulu', def: 'bekci', pos: { x: 23.7, z: 15.5 }, facing: Math.PI, patrol: [
      { pos: { x: 23.7, z: 15.5 }, waitMs: 1600, look: Math.PI },
      { pos: { x: 24.45, z: 9.5 }, waitMs: 1900, look: -1.57 },
      { pos: { x: 23, z: 12.55 }, waitMs: 800, look: 0 },
    ] },
  ],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 11.6, z: 0, w: 2.8, d: 1.35 }, to: 'tuz-ambar' }],
  checkpoints: [{ id: 'setler', pos: start }],
  secrets: [{ id: 'olcek', pos: { x: 24.8, z: 1.2 } }],
} satisfies LevelDef;
