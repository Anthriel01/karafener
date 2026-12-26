import type { LevelDef } from '../../sim/contracts/level';
import { conduit, floor, hammer, high, lamp, low, patrol, pos, prop, room, screen } from '../levels-next/plan';

// Three dark ovens break up the long west path. On the east, the grooved floor leads
// past moving light to the quick crossing. The nearest flame is a few steps from spawn.
export default {
  ...room('dokum-potahane', 'foundry', 26, 22, 'canhane', 9, 14),
  zemheri: true,
  floors: [
    floor('stone', 0, 0, 26, 5), floor('wood', 0, 5, 6, 12),
    floor('stone', 6, 5, 14, 12), floor('wood', 20, 5, 6, 12), floor('stone', 0, 17, 26, 5),
  ],
  blockers: [
    high('forge/kiln', 0, 0, 4.4, 4.35), low('forge/bench', 12, 0, 3.3, 1.6),
    high('forge/kiln', 21.6, 0, 4.4, 3.6), high('cauldron', 5.7, 4.1, 2.9, 2.9),
    high('cauldron', 12.9, 4.65, 2.7, 2.7), low('goods/crates', 18.1, 6.3, 3.15, 1.25),
    high('forge/kiln', 1.9, 9, 4.5, 3.8), low('forge/anvil', 10.3, 10.2, 1.4, 1.6),
    high('cauldron', 15.3, 10.2, 2.8, 2.8), high('wall/plaster', 21.55, 10.1, 0.9, 5.6),
    low('goods/casks', 0.15, 16.3, 1.25, 3.5), low('goods/cart', 4.35, 15.55, 3.1, 1.75),
    high('forge/kiln', 9, 14.35, 3.75, 3.4), low('forge/bench', 16.7, 15.15, 2.8, 1.35),
    low('goods/crates', 5.15, 20.4, 3.5, 1.45), low('goods/cart', 21.7, 19.35, 3.15, 1.8),
  ],
  props: [prop('pail', 18, 13.4), prop('chain', 9, 11.05), prop('sack', 21.85, 4), prop('rope', 9.15, 18.3)],
  hammers: [hammer('kor', 11, 11, 3400, 1250, 7)],
  conduits: [conduit('fitil', 20, 18.5, 20, 4.15)],
  screens: [screen('kafes', 'kume', 6.75, 8.75, 0.2, 4.45), screen('perde', 'kul', 15.8, 4.5, 0.22, 3.65)],
  lamps: [lamp('don', 14.75, 15.7, 'sol'), lamp('goz', 10.8, 5.3, 'sol', true), lamp('yiv', 23.65, 8.8, 'sol')],
  spawns: [
    patrol('sol', 'bekci', [9.8, 3, 2100, 0], [4.95, 2.7, 850, 0], [5.05, 7.95, 2000, -1.57], [4.95, 2.7, 650, 1.57]),
    patrol('cirak', 'cirak', [17.35, 3.55, 1300, 1.57], [23.25, 4.65, 1600, 0], [23.65, 9.6, 1650, -1.57], [23.25, 4.65, 800, -1.57]),
    patrol('pota', 'fenerci', [8.4, 11, 1250, 0], [9.8, 8.4, 900, 1.57], [14.3, 8.9, 1100, 0], [9.8, 8.4, 800, 0]),
  ],
  secrets: [{ id: 'kirac', pos: pos(24.6, 14.65) }],
} satisfies LevelDef;
