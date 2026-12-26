/** It freezes and listens; `stillness` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'canci-listen',
  windupMs: 1500,
  activeMs: 80,
  recoverMs: 500,
  damage: balance.late.canci.heavyDamage,
  hitstopMs: 120,
  shape: { kind: 'circle', radius: 14 },
  // Short: a silent player is listened for again and again (`listenEveryMs`).
  cooldownMs: 2900,
  minRange: 4,
  maxRange: 14,
  handledBy: 'stillness',
  answer: 'hold-still',
};

export default attack;
