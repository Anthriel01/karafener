/** Lantern bearer: walking light. Swallow it and he runs to the nearest lamp for more. Speeds and xp provisional. */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const fenerci: EnemyDef = {
  id: 'fenerci',
  hp: 50,
  radius: 0.4,
  speeds: { patrol: 1.3, investigate: 2.2, chase: 3.4 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['weak-strike'],
  // In priority order.
  behaviours: [
    { id: 'startled' },
    { id: 'relamp' },
    { id: 'engage-melee' },
    { id: 'flank-hold' },
    { id: 'chase' },
    { id: 'discover-body' },
    { id: 'search' },
    { id: 'investigate' },
    { id: 'patrol' },
  ],
  animset: 'guard',
  model: 'fenerci',
  handlamp: { radius: 3.7, flinchMs: 1200, relightMs: 1500 },
  xp: 45,
};

export default fenerci;
