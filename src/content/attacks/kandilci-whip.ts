/** Double lash, delayed second arc. Only reached as a follow-up. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'kandilci-whip',
  windupMs: 440,
  activeMs: 80,
  recoverMs: 700,
  damage: balance.boss.kandilci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'arc', range: 3.2, angleDeg: 120 },
  cooldownMs: 0,
  maxRange: 3.2,
  answer: 'dash',
};

export default attack;
