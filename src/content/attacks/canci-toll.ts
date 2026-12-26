/** It rings its own bells; `self-toll` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';

const attack: AttackDef = {
  id: 'canci-toll',
  windupMs: 900,
  activeMs: 100,
  recoverMs: 500,
  damage: 0,
  hitstopMs: 0,
  shape: { kind: 'circle', radius: 12 },
  cooldownMs: 0,
  maxRange: 30,
  handledBy: 'self-toll',
  answer: 'move-while-deaf',
};

export default attack;
