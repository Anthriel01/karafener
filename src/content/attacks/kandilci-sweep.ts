/** Timings are provisional; damage comes from DESIGN.md. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const sweep: AttackDef = {
  id: 'kandilci-sweep',
  windupMs: 500,
  activeMs: 100,
  recoverMs: 500,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 2.4, angleDeg: 140 },
  cooldownMs: 1200,
  maxRange: 2.4,
  answer: 'dash',
};

export default sweep;
