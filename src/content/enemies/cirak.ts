/** Apprentice: carries the hand bell and rings it once he is searching. Speeds and xp provisional. */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const cirak: EnemyDef = {
  id: 'cirak',
  hp: 45,
  radius: 0.4,
  speeds: { patrol: 1.3, investigate: 2.2, chase: 3.4 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['weak-strike'],
  // In priority order.
  behaviours: [
    { id: 'startled' },
    { id: 'ring-bell' },
    { id: 'engage-melee' },
    { id: 'flank-hold' },
    { id: 'chase' },
    { id: 'discover-body' },
    { id: 'search' },
    { id: 'investigate' },
    { id: 'patrol' },
  ],
  animset: 'guard',
  model: 'cirak',
  handbell: { ringMs: 1200, radius: 14 },
  // The bell in his hand chimes with every step.
  stepHeardM: 8,
  xp: 40,
};

export default cirak;
