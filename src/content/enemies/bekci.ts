/** Guard. hp, speeds and xp are provisional (not fixed by DESIGN.md). */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const bekci: EnemyDef = {
  id: 'bekci',
  hp: 60,
  radius: 0.4,
  speeds: { patrol: 1.4, investigate: 2.4, chase: 3.6 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['guard-strike'],
  behaviours: [{ id: 'idle' }],
  animset: 'guard',
  model: 'guard',
  blocksFrontWhenLit: true,
  xp: 40,
};

export default bekci;
