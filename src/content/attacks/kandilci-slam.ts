/** Timings are provisional; damage comes from DESIGN.md. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const slam: AttackDef = {
  id: 'kandilci-slam',
  windupMs: 800,
  activeMs: 100,
  recoverMs: 700,
  damage: balance.boss.kandilci.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'circle', radius: 2.0, offset: 1.2 },
  cooldownMs: 2500,
  maxRange: 3.0,
  answer: 'dash',
};

export default slam;
