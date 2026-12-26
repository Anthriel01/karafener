/** Speed and range are provisional. */
import type { ProjectileDef } from '../../sim/contracts/content';

const projectile: ProjectileDef = {
  id: 'crossbow-bolt',
  speed: 16,
  radius: 0.1,
  maxRange: 14,
  stickMs: 2000,
  model: 'bolt',
};

export default projectile;
