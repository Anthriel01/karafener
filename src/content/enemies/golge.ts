/** Shade: a puppet watchman, solid only in light. Speeds and xp provisional. */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const golge: EnemyDef = {
  id: 'golge',
  hp: 40,
  radius: 0.4,
  speeds: { patrol: 1.2, investigate: 2, chase: 3.2 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['guard-strike'],
  // In priority order. It tends no lamps: swallowing its light is how it is put away.
  behaviours: [
    { id: 'startled' },
    { id: 'engage-melee' },
    { id: 'flank-hold' },
    { id: 'chase' },
    { id: 'search' },
    { id: 'investigate' },
    { id: 'patrol' },
  ],
  animset: 'guard',
  model: 'golge',
  shadow: { reformMs: 600 },
  xp: 40,
};

export default golge;
