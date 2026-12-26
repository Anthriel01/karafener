import type { LevelDef } from '../../sim/contracts/level';
import { levelStrings } from '../strings/levels';

const { name, secret } = levelStrings.sokak;
const start = { x: 6, z: 13.25 };

export default {
  id: 'gumruk-sokak', name, theme: 'customs', size: { w: 12, d: 15 },
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 12, d: 15 } }],
  blockers: [
    { skin: 'house/two-storey', height: 'high', rect: { x: 0, z: 9, w: 3.2, d: 5.9 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 3.2, z: 10.2, w: 2.1, d: 1 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 9.1, z: 10.2, w: 1.8, d: 2.85 } },
    { skin: 'bales/tarred', height: 'high', rect: { x: 2.25, z: 4.8, w: 1.1, d: 3.8 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 8.5, z: 5.4, w: 2.75, d: 1 } },
    { skin: 'wall/plaster', height: 'high', rect: { x: 0, z: 2.6, w: 3.6, d: 0.75 } },
    { skin: 'goods/crates', height: 'high', rect: { x: 8.8, z: 0, w: 2, d: 1.8 } },
  ],
  props: [
    { asset: 'sack', pos: { x: 10.9, z: 4.95 } }, { asset: 'jar', pos: { x: 0.5, z: 8.58 } },
    { asset: 'rope', pos: { x: 11.25, z: 8.8 }, rot: 0.3 },
  ],
  lamps: [{ id: 'rihtim', type: 'street-lamp', pos: { x: 6.45, z: 7.55 }, keeper: 'nobet' }],
  spawns: [{
    id: 'nobet', def: 'bekci', pos: { x: 5.5, z: 4.25 }, facing: Math.PI / 2,
    patrol: [
      { pos: { x: 5.5, z: 4.25 }, waitMs: 3200, look: Math.PI / 2 },
      { pos: { x: 8, z: 4.25 }, waitMs: 2300, look: 0.24 },
      { pos: { x: 8, z: 8.5 }, waitMs: 2600, look: 1.4 },
      { pos: { x: 8, z: 4.25 }, waitMs: 650, look: -1.57 },
    ],
  }],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 4.8, z: 0, w: 2.5, d: 1.35 }, to: 'gumruk-avlu' }],
  checkpoints: [{ id: 'rihtim', pos: start }],
  secrets: [{ id: 'muhur', pos: { x: 11.1, z: 3.1 }, text: secret }],
  hints: [
    { rect: { x: 4.7, z: 11.65, w: 3.5, d: 1.85 }, key: 'Q', text: '' },
    { rect: { x: 3.3, z: 8.45, w: 2.6, d: 1.7 }, key: 'Shift', text: '' },
  ],
} satisfies LevelDef;
