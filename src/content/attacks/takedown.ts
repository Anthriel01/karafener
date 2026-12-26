import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const takedown: AttackDef = {
  id: 'takedown',
  ...balance.combat.takedown,
  shape: { kind: 'arc', range: 1.5, angleDeg: 120 },
  cooldownMs: 0,
  maxRange: 1.5,
  dashCancel: true,
};

export default takedown;
