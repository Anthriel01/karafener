/** A fixed bell house for the Çancı tests, so that tuning the real room cannot move their ground. */
import type { LevelDef } from '../../src/sim/contracts/level';

const room = (id: string, w: number, d: number): LevelDef => ({
  id,
  name: id,
  size: { w, d },
  theme: 'customs',
  floors: [],
  blockers: [],
  props: [],
  lamps: [],
  spawns: [],
  playerStart: { pos: { x: w / 2, z: d - 1.5 }, facing: Math.PI },
  exits: [],
  checkpoints: [],
});

export const canhane: LevelDef = {
  ...room('canhane', 22, 18),
  // Where the foundry lamps hang does not matter to a blind boss, only to the player's own nerves.
  lamps: [
    { id: 'l1', type: 'wall-lamp', pos: { x: 1, z: 9 } },
    { id: 'l2', type: 'wall-lamp', pos: { x: 21, z: 9 } },
    { id: 'l3', type: 'brazier', pos: { x: 6, z: 14 } },
    { id: 'l4', type: 'brazier', pos: { x: 16, z: 4 } },
  ],
  bells: [
    { id: 'bati', pos: { x: 5, z: 6 } },
    { id: 'dogu', pos: { x: 17, z: 6 } },
    { id: 'guney', pos: { x: 11, z: 14 } },
  ],
  hammers: [{ id: 'cekic', pos: { x: 11, z: 9 }, periodMs: 6000, windowMs: 2000, radius: 7 }],
  spawns: [{ id: 'boss', def: 'canci', pos: { x: 11, z: 5 }, facing: 0 }],
};
