/** Owner: engineer A. Suspicion, awareness, hearing, "why did they see me". */
import type { System } from '../contracts/system';

export function createPerceptionSystem(): System {
  return { id: 'perception', update: () => {} };
}
