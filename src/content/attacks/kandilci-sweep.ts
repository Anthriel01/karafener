/** Pole swing (V0-CONTENT). */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-sweep',
  windupMs: 620,
  activeMs: 90,
  recoverMs: 520,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 3, angleDeg: 150 },
  cooldownMs: 1200,
  maxRange: 3,
  answer: 'back-or-dash-through',
};

export default attack;
