/** The cloth takes one side of the stage; `curtain-swallow` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'hayali-swallow',
  windupMs: 1100,
  activeMs: 120,
  recoverMs: 900,
  damage: balance.late.hayali.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'circle', radius: 12 },
  cooldownMs: 0,
  maxRange: 30,
  handledBy: 'curtain-swallow',
  answer: 'cross-curtain',
};

export default attack;
