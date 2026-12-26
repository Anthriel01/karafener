/** A weak blow from someone whose hands are full: the lantern bearer, the apprentice. */
import type { AttackDef } from '../../sim/contracts/content';

const weakStrike: AttackDef = {
  id: 'weak-strike',
  windupMs: 400,
  activeMs: 70,
  recoverMs: 500,
  damage: 15,
  hitstopMs: 60,
  shape: { kind: 'arc', range: 1.5, angleDeg: 90 },
  cooldownMs: 900,
  maxRange: 1.5,
  parryable: false,
  answer: 'dash',
};

export default weakStrike;
