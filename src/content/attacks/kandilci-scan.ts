/** Phase 3: a beam from its body turns 270 degrees. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-scan',
  windupMs: 800,
  activeMs: 2600,
  recoverMs: 900,
  damage: balance.boss.kandilci.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'line', length: 9, width: 0.8 },
  cooldownMs: 10000,
  maxRange: 9,
  handledBy: 'light-sweep',
  answer: 'take-cover',
};

export default attack;
