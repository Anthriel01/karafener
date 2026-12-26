/** The mallet on a ringing bell; `bell-bait` resolves it. It never touches the player. */
import type { AttackDef } from '../../sim/contracts/content';

const attack: AttackDef = {
  id: 'canci-strike',
  windupMs: 600,
  activeMs: 100,
  recoverMs: 500,
  damage: 0,
  hitstopMs: 0,
  shape: { kind: 'circle', radius: 1, offset: 2 },
  cooldownMs: 0,
  maxRange: 3,
  handledBy: 'bell-bait',
  answer: 'strike-after',
};

export default attack;
