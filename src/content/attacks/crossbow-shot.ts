/** Crossbow: 900 ms aim, locked for the last 250 ms. */
import type { AttackDef } from '../../sim/contracts/content';

const attack: AttackDef = {
  id: 'crossbow-shot',
  windupMs: 900,
  activeMs: 60,
  recoverMs: 300,
  damage: 25,
  hitstopMs: 80,
  shape: { kind: 'projectile', projectile: 'crossbow-bolt' },
  // Recovery plus cooldown make up the 1600 ms reload.
  cooldownMs: 1300,
  maxRange: 11,
  aimLockMs: 250,
  answer: 'sidestep-late',
};

export default attack;
