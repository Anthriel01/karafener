import type { LevelDef } from '../../sim/contracts/level';
import { floor, hammer, lamp, pos, prop, room } from '../levels-next/plan';

// Suspended fittings only. Every bell-to-bell rush has an unobstructed line.
export default {
  ...room('canhane', 'foundry', 22, 18, 'siginak', 11, 11, true),
  floors: [
    floor('wood', 0, 0, 4.5, 18), floor('stone', 4.5, 0, 13, 18), floor('wood', 17.5, 0, 4.5, 18),
  ],
  blockers: [],
  props: [prop('chain', 1.2, 1.2), prop('rope', 20.9, 16.5), prop('pail', 20.9, 1.35), prop('rope', 1.15, 16.9)],
  bells: [
    { id: 'tok', pos: pos(3.5, 12.5) }, { id: 'tiz', pos: pos(11, 3.3) }, { id: 'pes', pos: pos(18.5, 12.5) },
  ],
  hammers: [hammer('merkez', 11, 9, 4200, 1450, 7.75)],
  lamps: [lamp('bati', 3.5, 4.8), lamp('dogu', 18.5, 4.8), lamp('kivilcim', 6, 14, undefined, true)],
  spawns: [{ id: 'usta', def: 'canci', pos: pos(11, 5.8), facing: 0 }],
} satisfies LevelDef;
