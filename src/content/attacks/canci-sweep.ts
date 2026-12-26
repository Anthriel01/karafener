/** Mallet swing (V1-V3 §4). */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'canci-sweep',
  windupMs: 560,
  activeMs: 90,
  recoverMs: 560,
  damage: balance.late.canci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 3, angleDeg: 170 },
  cooldownMs: 1200,
  maxRange: 3,
  answer: 'back-or-dash-through',
};

export default attack;
