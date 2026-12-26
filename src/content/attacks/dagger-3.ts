import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const dagger: AttackDef = {
  id: 'dagger-3',
  ...balance.combat.daggers[2],
  shape: { kind: 'arc', range: 1.5, angleDeg: 100 },
  lunge: 0.6,
  cooldownMs: 0,
  maxRange: 1.5,
  parryable: true,
};

export default dagger;
