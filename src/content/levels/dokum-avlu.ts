import type { LevelDef } from '../../sim/contracts/level';
import { floor, hammer, high, lamp, low, patrol, pos, prop, room } from '../levels-next/plan';

// The entrance apron is inside the radius, out of earshot. Follow a blow across the apron
// or slip around the west battery while the two sentries face each other.
export default {
  ...room('dokum-avlu', 'foundry', 22, 19, 'dokum-oluk', 14, 10),
  floors: [
    floor('stone', 0, 0, 22, 8), floor('wood', 0, 8, 6, 5), floor('stone', 6, 8, 16, 5),
    floor('stone', 0, 13, 22, 6),
  ],
  blockers: [
    high('forge/kiln', 0, 0, 4.1, 3.6), low('forge/anvil', 6, 1.3, 2.3, 1.4),
    high('forge/kiln', 17.5, 0, 4.5, 3.25),
    low('goods/cart', 0.2, 7.8, 1.7, 3.1), high('forge/kiln', 4.85, 6.5, 3.4, 4.25),
    low('forge/anvil', 10.3, 11.7, 1.4, 1.6),
    high('wall/plaster', 14.65, 7.95, 0.85, 4.2), low('goods/crates', 17.6, 8, 3, 1.15),
    low('goods/casks', 2.1, 14.9, 3.3, 1.1), low('forge/bench', 6.45, 12.85, 2.55, 1.3),
    low('goods/cart', 14.3, 15.7, 3.15, 1.85), low('goods/crates', 20.6, 12.65, 1.3, 3.45),
  ],
  props: [prop('chain', 9.35, 12.55), prop('pail', 8.65, 8.95), prop('rope', 17.95, 16.8), prop('jar', 4.45, 1.6)],
  hammers: [hammer('demir', 11, 12.5, 4300, 1550, 7.5)],
  lamps: [lamp('tav', 9.65, 7.65, 'kalfa', true), lamp('kopru', 3.5, 5.3, 'kalfa'), lamp('ocak', 18, 10.9, 'kul')],
  spawns: [
    patrol('kalfa', 'bekci', [9.5, 4.8, 1800, -1.57], [3.15, 4.85, 1700, 0], [9.7, 5.1, 1300, 0], [13.9, 5, 2200, 1.57]),
    patrol('kul', 'bekci', [18.4, 5.8, 1700, -1.57], [13.1, 5.9, 1400, 0], [13, 10.3, 1100, -1.57], [13, 6, 600, 1.57]),
  ],
  secrets: [{ id: 'kalip', pos: pos(20.95, 5) }],
} satisfies LevelDef;
