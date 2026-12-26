import type { LevelDef } from '../../sim/contracts/level';
import { conduit, floor, high, lamp, low, patrol, pos, prop, room, screen } from '../levels-next/plan';

// The first copper mouth faces the entry. A cut rope can pull the apprentice off the east gate.
export default {
  ...room('dokum-oluk', 'foundry', 25, 20, 'dokum-potahane', 18, 6),
  floors: [
    floor('stone', 0, 0, 25, 7), floor('wood', 0, 7, 10, 6),
    floor('stone', 10, 7, 15, 6), floor('stone', 0, 13, 25, 7),
  ],
  blockers: [
    high('forge/kiln', 0, 0, 5, 3.3), low('goods/crates', 7, 0, 3.3, 1.3),
    high('forge/kiln', 11, 3.4, 3.65, 3.6), low('forge/bench', 21, 0.3, 3.1, 1.3),
    low('goods/cart', 1.9, 6.45, 3, 1.75), high('wall/plaster', 7.85, 5.15, 0.85, 6.3),
    high('cauldron', 2.8, 10.5, 2.4, 2.4), low('forge/anvil', 9.85, 8.98, 1.65, 1.25),
    high('forge/kiln', 15.8, 10.45, 3.9, 3.05), high('cauldron', 21.2, 6.5, 2.55, 2.55),
    low('goods/casks', 23.75, 12, 1.2, 3.45), low('goods/crates', 0.2, 15.6, 3.3, 1.15),
    low('forge/bench', 9.2, 16.55, 3.3, 1.4), low('goods/cart', 17.5, 17.6, 3.1, 1.85),
  ],
  props: [prop('chain', 8.2, 12), prop('pail', 20.8, 7.1), prop('sack', 4.6, 8.75), prop('rope', 18, 17.1)],
  screens: [screen('kafes', 'elek', 16.95, 7.75, 2.7, 0.2)],
  conduits: [conduit('yiv', 7, 14.5, 20.35, 4.2)],
  lamps: [lamp('aski', 6.05, 13.2, 'kurek', true), lamp('agiz', 17.55, 4.7, 'usta'), lamp('tabla', 13.8, 12.8, 'usta')],
  spawns: [
    patrol('usta', 'bekci', [10.1, 8.2, 1700, 1.57], [14.8, 8.35, 1550, 0], [14.8, 14.8, 1550, 1.57], [14.8, 8.45, 950, -1.57]),
    patrol('kurek', 'bekci', [6.4, 4.15, 1650, -1.57], [6.4, 9.2, 1900, 1.57], [2.2, 9.2, 1600, 0], [6.4, 9.2, 800, 3.14]),
    patrol('zil', 'cirak', [17.9, 2.65, 1700, -1.57], [16.2, 6.35, 1300, 0], [22.9, 4.5, 1700, 1.57]),
  ],
  secrets: [{ id: 'kulak', pos: pos(1.2, 4.5) }],
} satisfies LevelDef;
