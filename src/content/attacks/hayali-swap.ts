/** It gathers itself and steps through the cloth; `shadow-stage` moves it when it bites. */
import type { AttackDef } from '../../sim/contracts/content';

const attack: AttackDef = {
  id: 'hayali-swap',
  windupMs: 600,
  activeMs: 60,
  recoverMs: 400,
  damage: 0,
  hitstopMs: 0,
  shape: { kind: 'circle', radius: 1 },
  cooldownMs: 0,
  maxRange: 30,
  handledBy: 'shadow-stage',
  answer: 'strike-after',
};

export default attack;
