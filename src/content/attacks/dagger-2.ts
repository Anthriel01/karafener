import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const dagger: AttackDef = {
  id: 'dagger-2',
  ...balance.combat.daggers[1],
  shape: { kind: 'arc', range: 1.5, angleDeg: 100 },
  cooldownMs: 0,
  maxRange: 1.5,
  parryable: true,
  dashCancel: true,
};

export default dagger;
