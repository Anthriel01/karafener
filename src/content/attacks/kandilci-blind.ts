/** Wide slow swing at the place it lost you; the recovery is the 1.2 s opening. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-blind',
  windupMs: 1000,
  activeMs: 150,
  recoverMs: 1200,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 3.5, angleDeg: 220 },
  cooldownMs: 0,
  maxRange: 3.5,
  answer: 'step-back-then-punish',
};

export default attack;
