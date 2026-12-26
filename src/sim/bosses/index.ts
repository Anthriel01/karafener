/** Owner: engineer B. Phase thresholds and mechanics; runs after `ai` so it can override intents. */
import type { System } from '../contracts/system';

export function createBossSystem(): System {
  return { id: 'bosses', update: () => {} };
}
