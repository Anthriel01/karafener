/** A stab with the puppet rod. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'hayali-thrust',
  windupMs: 500,
  activeMs: 80,
  recoverMs: 600,
  damage: balance.late.hayali.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'line', length: 3, width: 0.7 },
  cooldownMs: 1400,
  maxRange: 3,
  answer: 'sidestep',
};

export default attack;
