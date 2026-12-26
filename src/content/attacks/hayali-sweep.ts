/** The strings swept in a wide arc. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'hayali-sweep',
  windupMs: 640,
  activeMs: 120,
  recoverMs: 600,
  damage: balance.late.hayali.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 2.8, angleDeg: 160 },
  cooldownMs: 1800,
  maxRange: 2.6,
  answer: 'back-or-dash-through',
};

export default attack;
