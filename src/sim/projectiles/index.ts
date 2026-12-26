/** Owner: engineer B. Flight, impact, arrow light pools. */
import type { System } from '../contracts/system';

export function createProjectileSystem(): System {
  return { id: 'projectiles', update: () => {} };
}
