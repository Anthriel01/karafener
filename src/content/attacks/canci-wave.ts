/** A ring of sound; `shockwave` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'canci-wave',
  windupMs: 700,
  activeMs: 60,
  recoverMs: 600,
  damage: balance.late.canci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'circle', radius: 12 },
  cooldownMs: 7000,
  minRange: 2.5,
  maxRange: 11,
  handledBy: 'shockwave',
  answer: 'dash-through',
};

export default attack;
