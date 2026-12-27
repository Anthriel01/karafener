import type { LevelDef } from '../../sim/contracts/level';
import { floor, high, lamp, pos, prop, room, screen } from '../levels-next/plan';

// Each wing has two full-width bypasses. The central seam can be removed independently.
export default {
  ...room('perde-sahnesi', 'theatre', 24, 18, 'end', 12, 12, true),
  floors: [floor('stone', 0, 0, 5.5, 18), floor('wood', 5.5, 0, 13, 18), floor('stone', 18.5, 0, 5.5, 18)],
  blockers: [high('arcade/column', 2.2, 8.35, 1.1, 1.3), high('arcade/column', 20.7, 8.35, 1.1, 1.3)],
  screens: [
    screen('perde', 'orta', 10.45, 8.9, 3.1, 0.2),
    screen('perde', 'sol', 5.5, 8.9, 4.95, 0.2),
    screen('perde', 'sag', 13.55, 8.9, 4.95, 0.2),
    // The stage cloth is the fight itself: only its master tears it.
  ].map((cloth) => ({ ...cloth, tearable: false })),
  props: [prop('jar', 0.85, 0.9), prop('jar', 23.15, 0.9), prop('rope', 1, 16.5), prop('rope', 23, 16.5)],
  lamps: [
    lamp('on-sol', 8.45, 12.6), lamp('on-sag', 15.55, 12.6),
    lamp('arka-sol', 8.45, 5.4), lamp('arka-sag', 15.55, 5.4),
  ],
  spawns: [{ id: 'hayali', def: 'hayali', pos: pos(12, 6.6), facing: 0 }],
} satisfies LevelDef;
