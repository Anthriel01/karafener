import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const guardStrike: AttackDef = {
  id: 'guard-strike',
  ...balance.combat.guardStrike,
  shape: { kind: 'arc', range: 1.7, angleDeg: 90 },
  cooldownMs: 900,
  maxRange: 1.7,
  parryable: false,
  answer: 'dash',
};

export default guardStrike;
