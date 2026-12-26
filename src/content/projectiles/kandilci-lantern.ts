/** Lobbed at a spot; numbers provisional. */
import type { ProjectileDef } from '../../sim/contracts/content';

const projectile: ProjectileDef = {
  id: 'kandilci-lantern',
  speed: 9,
  radius: 0.25,
  maxRange: 10,
  stickMs: 0,
  splashRadius: 1.2,
  light: { radius: 2.5, intensity: 1, ttlMs: 8000, source: 'handlamp' },
  model: 'lantern',
};

export default projectile;
