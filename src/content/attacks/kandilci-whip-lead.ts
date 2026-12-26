/** Double lash, first arc. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-whip-lead',
  windupMs: 480,
  activeMs: 80,
  recoverMs: 160,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 3.2, angleDeg: 120 },
  cooldownMs: 2500,
  maxRange: 3.2,
  followUp: 'kandilci-whip',
  answer: 'wait-for-second',
};

export default attack;
