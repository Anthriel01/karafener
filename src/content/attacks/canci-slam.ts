/** The mallet on the floor. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'canci-slam',
  windupMs: 900,
  activeMs: 100,
  recoverMs: 900,
  damage: balance.late.canci.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'circle', radius: 4 },
  cooldownMs: 5000,
  maxRange: 3.8,
  answer: 'retreat',
};

export default attack;
