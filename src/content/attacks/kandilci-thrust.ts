/** Pole thrust (V0-CONTENT). */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-thrust',
  windupMs: 520,
  activeMs: 80,
  recoverMs: 600,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'line', length: 5.5, width: 0.9 },
  cooldownMs: 2000,
  minRange: 2.5,
  maxRange: 5.5,
  answer: 'sidestep',
};

export default attack;
