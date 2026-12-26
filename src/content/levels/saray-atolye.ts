import type { LevelDef } from '../../sim/contracts/level';
import { floor, high, lamp, low, patrol, pos, prop, room, screen } from '../levels-next/plan';

// Two offset light boxes. The player's first puppet is on the other side of a curtain.
// Both side aisles stay open even when no cloth has been cut.
export default {
  ...room('saray-atolye', 'workshop', 23, 20, 'perde-sahnesi', 10, 13),
  floors: [floor('stone', 0, 0, 4, 20), floor('wood', 4, 0, 15, 20), floor('stone', 19, 0, 4, 20)],
  blockers: [
    high('refuge/wardrobe', 0, 1.5, 1, 4), high('stage/stand', 4.65, 0.1, 3.5, 1.15),
    low('refuge/terms', 13.9, 0.35, 3.25, 1.4), high('stage/stand', 21.65, 2.9, 1.15, 3.3),
    high('arcade/column', 4, 5.8, 1, 1), high('arcade/column', 11, 5.8, 1, 1),
    low('stage/bench', 6.35, 8.85, 3.75, 1.25), high('stage/stand', 15.6, 5.8, 3.3, 1.1),
    high('arcade/column', 10.5, 13.7, 1, 1), high('arcade/column', 18, 13.7, 1, 1),
    low('stage/bench', 1.7, 11.75, 3.35, 1.35), high('stage/stand', 7, 13.3, 1.1, 3.25),
    low('goods/crates', 2.5, 17.4, 3.35, 1.3), low('stage/bench', 17.6, 17.75, 3.35, 1.35),
    low('goods/casks', 21.65, 10.1, 1.2, 3.5),
  ],
  screens: [
    screen('perde', 'tasvir', 11.5, 14.1, 6.5, 0.18), screen('perde', 'ayna', 5, 6.15, 6, 0.18),
    screen('perde', 'kanat', 18.55, 7, 0.18, 3.85), screen('kafes', 'askilik', 4.5, 6.8, 0.2, 3.25),
  ],
  props: [prop('jar', 15.2, 6.6), prop('rope', 17.2, 18.75), prop('jar', 1.5, 2.2)],
  lamps: [lamp('fitil', 13.75, 12.5, 'keski', true), lamp('astar', 7.5, 4.2, 'keski'), lamp('ayna', 17.45, 8.85, 'keski')],
  spawns: [
    patrol('deri', 'golge', [14.55, 11.7, 1900, 0], [11.3, 11.55, 1400, -1.57]),
    patrol('sedef', 'golge', [6.5, 4.75, 1400, 0], [9.95, 4.6, 1000, 0]),
    patrol('keski', 'bekci', [13.35, 3.35, 2000, -1.57], [13.35, 8.55, 1500, 1.57], [17.2, 8.65, 1650, 0], [13.35, 8.55, 950, 3.14]),
  ],
  secrets: [{ id: 'zilli', pos: pos(2.45, 1.3) }],
} satisfies LevelDef;
