/** Difficulty and shift conditions as data; `modifiersFor` folds a choice into the sim's one object. */
import { NO_MODIFIERS, type Modifiers } from '../sim/contracts/modifiers';

export const DIFFICULTIES = {
  fisilti: { damageTaken: 0.7, detectionTime: 1.3 },
  gece: { damageTaken: 1, detectionTime: 1 },
  zemheri: { damageTaken: 1.25, detectionTime: 0.85 },
} as const satisfies Record<string, Partial<Modifiers>>;

export type DifficultyId = keyof typeof DIFFICULTIES;
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];
export const DEFAULT_DIFFICULTY: DifficultyId = 'gece';

/** Optional conditions, chosen in the hideout. They give a mark, never power. */
export const SHIFTS = {
  'tek-fitil': { noRelight: true, emberCap: 2 },
  'kor-fener': { noArrows: true },
  'uyanik-gece': { startUneasy: true },
} as const satisfies Record<string, Partial<Modifiers>>;

export type ShiftId = keyof typeof SHIFTS;
export const SHIFT_IDS = Object.keys(SHIFTS) as ShiftId[];

export function modifiersFor(difficulty: DifficultyId, shifts: readonly ShiftId[]): Modifiers {
  return Object.assign({ ...NO_MODIFIERS }, DIFFICULTIES[difficulty], ...shifts.map((id) => SHIFTS[id]));
}
