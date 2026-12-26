/** Owner: engineer B. XP claims, level up cards, checkpoints, exits, death shadows. */
import type { System } from '../contracts/system';

export { createProgressionService, createProfile } from './service';
export { xpToNext } from './xp';

export function createProgressionSystem(): System {
  return { id: 'progression', update: () => {} };
}
