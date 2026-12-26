import type { LevelDef } from '../../sim/contracts/level';
import names from '../strings/tr/levels';

const start = { x: 6, z: 8 };
export const stations = {
  names: { x: 2.7, z: 2.2 },
  wardrobe: { x: 2.2, z: 6.1 },
  terms: { x: 8.7, z: 5.5 },
};

const refuge: LevelDef = {
  id: 'siginak', name: names['level.siginak.name'][0], theme: 'cistern', size: { w: 12, d: 10 },
  floors: [
    { asset: 'floor/stone', rect: { x: 0, z: 0, w: 12, d: 4 } },
    { asset: 'floor/wood', rect: { x: 0, z: 4, w: 4.4, d: 6 } },
    { asset: 'floor/stone', rect: { x: 4.4, z: 4, w: 3.2, d: 6 } },
    { asset: 'floor/wood', rect: { x: 7.6, z: 4, w: 4.4, d: 6 } },
  ],
  blockers: [
    { skin: 'refuge/names', height: 'high', rect: { x: 0.6, z: 0, w: 3.3, d: 0.7 } },
    { skin: 'refuge/wardrobe', height: 'high', rect: { x: 0.15, z: 4.55, w: 0.85, d: 3.1 } },
    { skin: 'refuge/terms', height: 'low', rect: { x: 8.25, z: 3.1, w: 2.65, d: 1.35 } },
    { skin: 'arcade/column', height: 'high', rect: { x: 10.85, z: 0, w: 1.15, d: 1.15 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 9.15, z: 8.65, w: 2.75, d: 1.2 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 1.1, z: 8.85, w: 2.45, d: 1.1 } },
  ],
  props: [
    { asset: 'jar', pos: { x: 0.65, z: 3.8 } },
    { asset: 'rope', pos: { x: 3.96, z: 8.95 } },
    { asset: 'sack', pos: { x: 10.8, z: 8.24 } },
  ],
  lamps: [], spawns: [],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 4.7, z: 0, w: 2.6, d: 1.3 }, to: 'tuz-rampa' }],
  checkpoints: [{ id: 'sarnic', pos: start }],
};

// One physical doorway. The campaign picks the destination on entry to prevent sequence breaks.
export function refugeFor(afterBell: boolean): LevelDef {
  return afterBell ? { ...refuge, exits: [{ ...refuge.exits[0]!, to: 'saray-bahce' }] } : refuge;
}

export default refuge;
