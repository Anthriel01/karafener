/** Oil at the last seen point; ignites later. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-oil',
  windupMs: 500,
  activeMs: 60,
  recoverMs: 500,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'circle', radius: 1.8 },
  cooldownMs: 7000,
  maxRange: 12,
  handledBy: 'oil-ignite',
  answer: 'move',
};

export default attack;
