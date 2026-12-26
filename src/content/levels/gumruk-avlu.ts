import type { LevelDef } from '../../sim/contracts/level';
import { levelStrings } from '../strings/levels';

const { name, secret } = levelStrings.avlu;
const start = { x: 12, z: 15.25 };

export default {
  id: 'gumruk-avlu', name, theme: 'customs', size: { w: 24, d: 18 },
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 24, d: 18 } }],
  blockers: [
    // The two stacks break the west lamp's beam except at the loading gap.
    { skin: 'house/two-storey', height: 'high', rect: { x: 0, z: 10.4, w: 3.6, d: 6.6 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 0, z: 6.2, w: 1.9, d: 3 } },
    { skin: 'bales/tarred', height: 'high', rect: { x: 5.65, z: 9.5, w: 1.2, d: 4.55 } },
    { skin: 'bales/tarred', height: 'high', rect: { x: 5.65, z: 3.5, w: 1.2, d: 4.1 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 2.2, z: 0.5, w: 3, d: 1.8 } },
    { skin: 'wall/plaster', height: 'high', rect: { x: 8.1, z: 3.6, w: 2.5, d: 0.8 } },
    // At the entry crates the central lamp is within a single draw. Leave a clear sprint line.
    { skin: 'goods/crates', height: 'low', rect: { x: 8.8, z: 13.3, w: 2.6, d: 1.05 } },
    { skin: 'goods/weighing', height: 'low', rect: { x: 9.1, z: 8.6, w: 1.95, d: 1.75 } },
    { skin: 'goods/crates', height: 'high', rect: { x: 14.45, z: 6.3, w: 1.35, d: 3.2 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 13.75, z: 12.45, w: 3, d: 1.72 } },
    // Staggered piers leave a diagonal shot back towards the scale.
    ...[3.2, 7.8, 12.4].map(z => ({
      skin: 'arcade/column', height: 'high' as const, rect: { x: 17.6, z, w: 1.22, d: 1.22 },
    })),
    { skin: 'oil/tun', height: 'high', rect: { x: 20.3, z: 0.2, w: 3.2, d: 1.85 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 21.75, z: 5.45, w: 2, d: 1 } },
    { skin: 'bales/tarred', height: 'low', rect: { x: 21.7, z: 9.4, w: 1.25, d: 3.8 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 18.9, z: 15.8, w: 3, d: 1.2 } },
  ],
  props: [
    { asset: 'sack', pos: { x: 9.45, z: 10.7 } }, { asset: 'sack', pos: { x: 8.91, z: 10.33 }, scale: 0.82 },
    { asset: 'rope', pos: { x: 5.85, z: 14.67 } }, { asset: 'jar', pos: { x: 23.3, z: 2.46 } },
    { asset: 'rope', pos: { x: 17.6, z: 16.9 }, rot: 1.35 },
  ],
  lamps: [
    { id: 'balya', type: 'wall-lamp', pos: { x: 7.55, z: 8.55 }, keeper: 'kapi' },
    { id: 'tarti', type: 'street-lamp', pos: { x: 12.92, z: 9.6 }, keeper: 'kantar' },
    { id: 'revak', type: 'wall-lamp', pos: { x: 19.45, z: 8.4 }, keeper: 'gezici' },
  ],
  spawns: [
    { id: 'kapi', def: 'bekci', pos: { x: 8.5, z: 2.25 }, facing: -1.57, patrol: [
      { pos: { x: 8.5, z: 2.25 }, waitMs: 2400, look: 1.57 },
      { pos: { x: 4.35, z: 2.85 }, waitMs: 2200, look: 0 },
      { pos: { x: 4.35, z: 8.55 }, waitMs: 2800, look: 1.57 },
      { pos: { x: 4.35, z: 2.85 }, waitMs: 600, look: 1.57 },
    ] },
    { id: 'kantar', def: 'bekci', pos: { x: 13.15, z: 2.6 }, facing: 1.57, patrol: [
      { pos: { x: 13.15, z: 2.6 }, waitMs: 3100, look: 1.57 },
      { pos: { x: 12.45, z: 6.2 }, waitMs: 2150, look: 0 },
      { pos: { x: 9.1, z: 6.2 }, waitMs: 2700, look: -1.57 },
    ] },
    { id: 'gezici', def: 'bekci', pos: { x: 17.3, z: 10.9 }, facing: 1.57, patrol: [
      { pos: { x: 17.3, z: 10.9 }, waitMs: 2600, look: -1.57 },
      { pos: { x: 20.4, z: 10.9 }, waitMs: 2300, look: 0 },
      { pos: { x: 20.4, z: 5.35 }, waitMs: 3100, look: 1.57 },
      { pos: { x: 16.7, z: 5.35 }, waitMs: 900, look: 0 },
    ] },
  ],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 11.05, z: 0, w: 2.6, d: 1.6 }, to: 'gumruk-esik' }],
  checkpoints: [{ id: 'avlu', pos: start }],
  secrets: [{ id: 'defter', pos: { x: 23, z: 3.6 }, text: secret }],
  hints: [{ rect: { x: 10, z: 12, w: 3.75, d: 2.3 }, key: 'Space', text: '' }],
} satisfies LevelDef;
