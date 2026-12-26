import names from '../strings/tr/levels';
import type { LevelDef } from '../../sim/contracts/level';

const start = { x: 15.5, z: 14.6 };
const west = { x: 0, z: 0, w: 10, d: 8 };
const east = { x: 13, z: 0, w: 9, d: 10 };
const ramps = [{ x: 0, z: 8, w: 3, d: 8 }, { x: 6, z: 8, w: 4, d: 8 }, { x: 18, z: 10, w: 4, d: 8 }];

export default {
  id: 'tuz-rampa', name: names['level.tuz-rampa.name'][0], theme: 'saltworks', size: { w: 22, d: 21 },
  // The keeper has to descend the inner ramp and cross the apron to tend the east light.
  terrain: [
    ...[west, east].map(rect => ({ kind: 'platform' as const, rect, y: 2 })),
    ...ramps.map(rect => ({ kind: 'ramp' as const, rect, axis: 'z' as const, from: 2, to: 0 })),
  ],
  floors: [
    { asset: 'floor/salt', rect: west }, { asset: 'floor/salt', rect: east },
    ...ramps.map(rect => ({ asset: 'floor/wood', rect })),
    { asset: 'floor/stone', rect: { x: 3, z: 8, w: 3, d: 8 } },
    { asset: 'floor/stone', rect: { x: 10, z: 0, w: 3, d: 16 } },
    { asset: 'floor/stone', rect: { x: 13, z: 10, w: 5, d: 6 } },
    { asset: 'floor/stone', rect: { x: 0, z: 16, w: 18, d: 5 } },
    { asset: 'floor/wood', rect: { x: 18, z: 18, w: 4, d: 3 } },
  ],
  blockers: [
    { skin: 'salt/rail', height: 'low', rect: { x: 9.74, z: 0, w: 0.26, d: 16 } },
    { skin: 'salt/rail', height: 'low', rect: { x: 2.74, z: 8, w: 0.26, d: 8 } },
    { skin: 'salt/rail', height: 'low', rect: { x: 6, z: 8, w: 0.26, d: 8 } },
    { skin: 'salt/sluice', height: 'high', rect: { x: 3, z: 7.45, w: 3, d: 0.55 } },
    { skin: 'salt/rail', height: 'low', rect: { x: 13, z: 0, w: 0.26, d: 10 } },
    { skin: 'salt/rail', height: 'low', rect: { x: 18, z: 10, w: 0.26, d: 8 } },
    // The low sill leaves the shot at x=15.5 clear. High cheeks stop both light and bolts.
    { skin: 'wall/plaster', height: 'high', rect: { x: 13, z: 9.44, w: 1.8, d: 0.56 } },
    { skin: 'salt/rail', height: 'low', rect: { x: 14.8, z: 9.74, w: 1.4, d: 0.26 } },
    { skin: 'wall/plaster', height: 'high', rect: { x: 16.2, z: 9.44, w: 1.8, d: 0.56 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 0.1, z: 0.3, w: 3.15, d: 1.92 } },
    { skin: 'salt/heap', height: 'high', rect: { x: 3.48, z: 4.1, w: 2.32, d: 1.9 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 8.4, z: 1.5, w: 1.2, d: 2.6 } },
    { skin: 'salt/shed', height: 'high', rect: { x: 13.3, z: 0, w: 4.75, d: 3.7 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 19.8, z: 5.05, w: 2.15, d: 3.1 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 10.1, z: 5.4, w: 1.16, d: 3.18 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 3.15, z: 9, w: 2.7, d: 4.45 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 12.5, z: 12.3, w: 2, d: 2.7 } },
    { skin: 'goods/crates', height: 'high', rect: { x: 9.7, z: 18.4, w: 3.2, d: 1.6 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 1.8, z: 18.75, w: 4.25, d: 2.15 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 16.6, z: 19.8, w: 2.3, d: 1.2 } },
  ],
  props: [
    { asset: 'pail', pos: { x: 14.1, z: 4.25 } }, { asset: 'sack', pos: { x: 14.75, z: 4.1 } },
    { asset: 'rope', pos: { x: 8.7, z: 4.73 } }, { asset: 'spade', pos: { x: 3.2, z: 4.9 }, rot: 0.9 },
    { asset: 'chain', pos: { x: 11.55, z: 18.01 }, scale: 0.75 },
    { asset: 'sack', pos: { x: 13, z: 15.4 } }, { asset: 'pail', pos: { x: 4.8, z: 13.8 } },
  ],
  lamps: [
    { id: 'mazgal', type: 'street-lamp', pos: { x: 15.5, z: 8.7 }, keeper: 'set' },
    { id: 'yuk', type: 'wall-lamp', pos: { x: 2.25, z: 5.25 }, keeper: 'set' },
  ],
  curfew: { bellAtMs: 68000 },
  screens: [{ id: 'ayrik', kind: 'kafes', rect: { x: 16.95, z: 10.4, w: 0.19, d: 3.85 } }],
  spawns: [
    { id: 'set', def: 'bekci', pos: { x: 8, z: 7 }, facing: 0, patrol: [
      { pos: { x: 8, z: 7 }, waitMs: 3400, look: 0 },
      { pos: { x: 7.25, z: 2.65 }, waitMs: 1800, look: -1.57 },
      { pos: { x: 2.4, z: 3.15 }, waitMs: 2200, look: 0 },
      { pos: { x: 7.25, z: 2.65 }, waitMs: 650, look: 0 },
    ] },
    { id: 'gozcu', def: 'arbaletci', pos: { x: 18.9, z: 4.4 }, facing: -1.1, patrol: [
      { pos: { x: 18.9, z: 4.4 }, waitMs: 2600, look: -1.1 },
      { pos: { x: 18.9, z: 9 }, waitMs: 2100, look: 0 },
      { pos: { x: 16.25, z: 6.6 }, waitMs: 1600, look: -1.57 },
    ] },
  ],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 4.1, z: 0, w: 2.6, d: 1.4 }, to: 'tuz-setler' }],
  checkpoints: [{ id: 'rampa', pos: start }],
  secrets: [{ id: 'damga', pos: { x: 20.8, z: 1.25 } }],
} satisfies LevelDef;
