/** Small yard for development and tests: one wall, one house, a crate stack, two lamps, one guard. */
import type { LevelDef } from '../../sim/contracts/level';
import { levelStrings } from '../strings/levels';

const testYard: LevelDef = {
  id: 'test-yard',
  name: levelStrings.testYard.name,
  size: { w: 20, d: 16 },
  theme: 'customs',
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 20, d: 16 } }],
  blockers: [
    { rect: { x: 8, z: 4, w: 0.5, d: 7 }, height: 'high' },
    { rect: { x: 14, z: 2, w: 3, d: 3 }, height: 'high' },
    { rect: { x: 11.5, z: 9, w: 2, d: 1 }, height: 'low' },
  ],
  props: [],
  lamps: [
    { id: 'l1', type: 'street-lamp', pos: { x: 5, z: 6 }, keeper: 'g1' },
    { id: 'l2', type: 'street-lamp', pos: { x: 14, z: 8 }, keeper: 'g1' },
  ],
  spawns: [
    {
      id: 'g1',
      def: 'bekci',
      pos: { x: 12, z: 12 },
      facing: -Math.PI / 2,
      patrol: [
        { pos: { x: 12, z: 12 }, waitMs: 1500 },
        { pos: { x: 17, z: 8 }, waitMs: 1500, look: Math.PI },
      ],
    },
  ],
  playerStart: { pos: { x: 3, z: 12 }, facing: Math.PI / 2 },
  exits: [{ rect: { x: 19, z: 6, w: 1, d: 3 }, to: 'end', requires: 'none' }],
  checkpoints: [{ id: 'start', pos: { x: 3, z: 12 } }],
  hints: [{ rect: { x: 1, z: 10, w: 4, d: 4 }, key: 'Shift', text: levelStrings.testYard.hintSneak }],
};

export default testYard;
