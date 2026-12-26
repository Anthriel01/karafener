/** The armoured watchman's chop: a long raise, a longer wrench back out. */
import type { AttackDef } from '../../sim/contracts/content';

const heavyChop: AttackDef = {
  id: 'heavy-chop',
  windupMs: 700,
  activeMs: 100,
  recoverMs: 900,
  damage: 40,
  hitstopMs: 120,
  shape: { kind: 'arc', range: 2.6, angleDeg: 90 },
  cooldownMs: 900,
  maxRange: 2.6,
  parryable: false,
  answer: 'dash',
};

export default heavyChop;
