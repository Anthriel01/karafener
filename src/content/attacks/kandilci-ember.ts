/** Ember ring; the recovery is the punish window. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-ember',
  windupMs: 950,
  activeMs: 100,
  recoverMs: 900,
  damage: balance.boss.kandilci.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'circle', radius: 3.2 },
  cooldownMs: 6000,
  maxRange: 3.2,
  answer: 'retreat',
};

export default attack;
