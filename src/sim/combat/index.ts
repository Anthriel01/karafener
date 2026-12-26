/** Owner: engineer B. Attack timelines, hit resolution, blocking, takedowns, death. */
import type { System } from '../contracts/system';

export function createCombatSystem(): System {
  return { id: 'combat', update: () => {} };
}
