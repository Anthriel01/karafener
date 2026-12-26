import type { LevelDef } from '../../sim/contracts/level';
import type { Vec2 } from '../../core/math';
import yard from '../levels/gumruk-avlu';

// Fixed sockets, selected by the campaign only on a successful delivery. Keep the lamp's XP and keeper id.
export const sockets = {
  balya: { x: 7.55, z: 11.45 },
  tarti: { x: 12.92, z: 6.85 },
  revak: { x: 19.45, z: 5.65 },
} as const;
export type Shift = keyof typeof sockets;
export type ShiftRoom = LevelDef & { serviceHook?: { lampId: string; pos: Vec2 } };

export function yardFor(shift?: Shift): ShiftRoom {
  if (!shift) return yard;
  const old = yard.lamps.find(l => l.id === shift)!;
  return {
    ...yard, serviceHook: { lampId: old.id, pos: old.pos },
    lamps: yard.lamps.map(l => l === old ? { ...l, pos: sockets[shift] } : l),
  };
}
