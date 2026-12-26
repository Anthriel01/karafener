import type { LevelDef } from '../../sim/contracts/level';
import { levelStrings } from '../strings/levels';

const { name, secret } = levelStrings.yaghane;
const start = { x: 10, z: 14.65 };
const keeper = 'usta';

export default {
  id: 'yaghane', name, theme: 'oilworks', size: { w: 20, d: 16 },
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 20, d: 16 } }],
  // Three metres of open sight between the kettles, even in the sweep phase.
  blockers: [
    { skin: 'cauldron', height: 'high', rect: { x: 6.3, z: 6.9, w: 2.2, d: 2.2 } },
    { skin: 'cauldron', height: 'high', rect: { x: 11.5, z: 6.9, w: 2.2, d: 2.2 } },
  ],
  props: [
    { asset: 'rope', pos: { x: 1.1, z: 6.8 } }, { asset: 'rope', pos: { x: 18.7, z: 13.6 }, rot: 1.5 },
  ],
  lamps: [
    { id: 'kuzey-bati', type: 'brazier', pos: { x: 4, z: 3 }, keeper },
    { id: 'kuzey-dogu', type: 'brazier', pos: { x: 16, z: 3 }, keeper },
    { id: 'guney-bati', type: 'brazier', pos: { x: 4, z: 13 }, keeper },
    { id: 'guney-dogu', type: 'brazier', pos: { x: 16, z: 13 }, keeper },
  ],
  spawns: [{ id: keeper, def: 'kandilci', pos: { x: 10, z: 5 }, facing: 0 }],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 8.7, z: 0, w: 2.6, d: 1.55 }, to: 'end', requires: 'boss' }],
  checkpoints: [{ id: 'yaghane-kapisi', pos: start }],
  secrets: [{ id: 'yuzuk', pos: { x: 1.28, z: 1.25 }, text: secret }],
} satisfies LevelDef;
