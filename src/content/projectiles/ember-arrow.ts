import type { ProjectileDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { lightMs, lightRadius } = balance.arrow;

const emberArrow: ProjectileDef = {
  id: 'ember-arrow',
  speed: 18, // provisional
  radius: 0.1,
  maxRange: 14, // provisional
  stickMs: lightMs,
  model: 'arrow',
  light: { radius: lightRadius, intensity: 1, ttlMs: lightMs },
};

export default emberArrow;
