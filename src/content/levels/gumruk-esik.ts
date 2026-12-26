import type { LevelDef } from '../../sim/contracts/level';
import { levelStrings } from '../strings/levels';

const { name, secret } = levelStrings.esik;
const start = { x: 10, z: 14.5 };

export default {
  id: 'gumruk-esik', name, theme: 'customs', size: { w: 20, d: 16 },
  floors: [
    { asset: 'floor/stone', rect: { x: 0, z: 0, w: 9.5, d: 16 } },
    { asset: 'floor/wood', rect: { x: 9.5, z: 0, w: 1, d: 16 } },
    { asset: 'floor/stone', rect: { x: 10.5, z: 0, w: 9.5, d: 16 } },
  ],
  blockers: [
    { skin: 'house/two-storey', height: 'high', rect: { x: 0, z: 3.4, w: 3.65, d: 6.75 } },
    { skin: 'oil/tun', height: 'high', rect: { x: 0.7, z: 12.65, w: 3.3, d: 1.95 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 5, z: 11, w: 3.4, d: 1.2 } },
    { skin: 'wall/plaster', height: 'high', rect: { x: 5.65, z: 4.1, w: 3.15, d: 0.8 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 4.3, z: 0.2, w: 2.8, d: 1 } },
    { skin: 'arcade/column', height: 'high', rect: { x: 11.25, z: 4.2, w: 1.24, d: 1.24 } },
    { skin: 'wall/plaster', height: 'high', rect: { x: 11.65, z: 11.5, w: 0.9, d: 3.45 } },
    { skin: 'bales/tarred', height: 'high', rect: { x: 15.6, z: 6.65, w: 1.1, d: 4.2 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 15.85, z: 2.6, w: 3.1, d: 1.75 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 16.15, z: 13, w: 3.4, d: 1.2 } },
  ],
  props: [
    { asset: 'rope', pos: { x: 3, z: 11.2 } }, { asset: 'sack', pos: { x: 4.77, z: 0.7 }, y: 0.95 },
    { asset: 'jar', pos: { x: 19.39, z: 12.56 } }, { asset: 'sack', pos: { x: 16.1, z: 11.1 } },
  ],
  // Seven metres between the two sources. Their bright cores overlap over the service trench.
  lamps: [
    { id: 'ilk', type: 'street-lamp', pos: { x: 6.5, z: 8.3 }, keeper: 'bakim' },
    { id: 'son', type: 'street-lamp', pos: { x: 13.5, z: 8.3 }, keeper: 'cirak' },
  ],
  spawns: [
    { id: 'bakim', def: 'bekci', pos: { x: 4.65, z: 9.55 }, facing: Math.PI, patrol: [
      { pos: { x: 4.65, z: 9.55 }, waitMs: 3100, look: Math.PI },
      { pos: { x: 8.7, z: 6.4 }, waitMs: 2300, look: 0.25 },
      { pos: { x: 4.65, z: 5.8 }, waitMs: 2600, look: -1.57 },
    ] },
    { id: 'cirak', def: 'bekci', pos: { x: 14.2, z: 3.5 }, facing: 0, patrol: [
      { pos: { x: 14.2, z: 3.5 }, waitMs: 2650, look: 0 },
      { pos: { x: 14.65, z: 8.9 }, waitMs: 2500, look: 1.57 },
      { pos: { x: 11.3, z: 9.4 }, waitMs: 2100, look: 0.15 },
    ] },
    { id: 'nisanci', def: 'arbaletci', pos: { x: 10, z: 2.55 }, facing: 0, patrol: [
      { pos: { x: 10, z: 2.55 }, waitMs: 3400, look: 0 },
      { pos: { x: 7.2, z: 2.55 }, waitMs: 2700, look: -1.57 },
    ] },
  ],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 8.7, z: 0, w: 2.6, d: 1.45 }, to: 'yaghane' }],
  checkpoints: [{ id: 'esik', pos: start }],
  secrets: [{ id: 'vana', pos: { x: 1.3, z: 1.3 }, text: secret }],
} satisfies LevelDef;
