/** Shade play; `sew-puppets` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';

const attack: AttackDef = {
  id: 'hayali-puppets',
  windupMs: 1200,
  activeMs: 60,
  recoverMs: 800,
  damage: 0,
  hitstopMs: 0,
  shape: { kind: 'circle', radius: 1.5 },
  cooldownMs: 0,
  maxRange: 30,
  handledBy: 'sew-puppets',
  answer: 'strike-after',
};

export default attack;
