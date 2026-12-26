import type { LevelDef } from '../../sim/contracts/level';
import { floor, high, lamp, low, patrol, pos, prop, room, screen } from '../levels-next/plan';

// A puppet first seen safely behind the hedge. Carry a full lantern under the law,
// or silence it and take the narrow path between the clipped beds and the colonnade.
export default {
  ...room('saray-bahce', 'garden', 24, 21, 'saray-atolye', 15, 9),
  curfew: { bellAtMs: 42000 },
  floors: [floor('stone', 0, 0, 24, 21)],
  blockers: [
    high('court/grove', 0, 0, 3.25, 4.3), low('court/hedge', 6, 0.2, 5, 1.1),
    high('court/grove', 19.35, 0.15, 4.5, 2.5), high('court/fountain', 9.9, 7.1, 4.2, 4.2),
    high('court/grove', 5.2, 4.4, 2.25, 4.15), low('court/hedge', 0, 10.2, 4.5, 1.15),
    low('court/hedge', 8.15, 12.5, 5.75, 1.15), high('court/grove', 16.45, 9, 2.35, 4.8),
    low('court/hedge', 16.5, 5.45, 4.5, 1.1), low('court/hedge', 20.8, 15.8, 3.1, 1.35),
    high('arcade/column', 3.8, 15.2, 1.2, 1.2), high('arcade/column', 14.45, 15.2, 1.2, 1.2),
    low('court/hedge', 1.2, 18.6, 4.45, 1.3), low('court/hedge', 14, 19.35, 4.1, 1.25),
  ],
  screens: [
    screen('perde', 'esinti', 5, 15.7, 3.05, 0.18), screen('perde', 'yel', 11.3, 15.7, 3.15, 0.18),
    screen('kafes', 'sarmasik', 5.6, 8.55, 0.2, 3.95), screen('perde', 'selvi', 16.65, 6.55, 0.2, 2.45),
  ],
  props: [prop('jar', 4.4, 16.95), prop('jar', 14.4, 16.9), prop('jar', 19.1, 3.15)],
  lamps: [lamp('tul', 12.3, 14.55, 'bahcivan', true), lamp('su', 8.7, 5.65, 'bahcivan'), lamp('havuz', 19.85, 8, 'bahcivan')],
  spawns: [
    patrol('bahcivan', 'bekci', [8.55, 3.2, 2100, 1.57], [8.5, 10.85, 1500, 0], [8.5, 3.2, 700, -1.57], [4.3, 3.25, 2000, 0]),
    patrol('bostan', 'fenerci', [21.75, 12, 1200, 0], [22.35, 4.1, 1500, -1.57], [15.55, 4.05, 1700, 0], [22.35, 4.1, 950, 0]),
    patrol('suret', 'golge', [12.3, 11.95, 2200, 0], [15.2, 11.9, 1100, 1.57]),
  ],
  secrets: [{ id: 'gonca', pos: pos(22.3, 13.95) }],
} satisfies LevelDef;
