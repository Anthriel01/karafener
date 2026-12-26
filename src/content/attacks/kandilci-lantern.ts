/** Thrown lantern; leaves a light that can be absorbed. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-lantern',
  windupMs: 560,
  activeMs: 40,
  recoverMs: 540,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'projectile', projectile: 'kandilci-lantern' },
  cooldownMs: 6000,
  minRange: 3,
  maxRange: 10,
  answer: 'run-then-absorb',
};

export default attack;
