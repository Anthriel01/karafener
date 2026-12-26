/** Crossbowman: holds ~9 m, aims, backs off when crowded, never tends lamps. Speeds and xp provisional. */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const arbaletci: EnemyDef = {
  id: 'arbaletci',
  hp: 45,
  radius: 0.4,
  speeds: { patrol: 1.3, investigate: 2.2, chase: 3.2 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['crossbow-shot'],
  // In priority order.
  behaviours: [
    { id: 'startled' },
    { id: 'engage-ranged' },
    { id: 'discover-body' },
    { id: 'search' },
    { id: 'investigate' },
    { id: 'patrol' },
  ],
  animset: 'arbaletci',
  model: 'crossbow',
  xp: 40,
};

export default arbaletci;
