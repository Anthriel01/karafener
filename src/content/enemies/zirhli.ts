/** Armoured watchman: the front is closed to blades; the answer is the shadow step to its back. Speeds and xp provisional. */
import type { EnemyDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;

const zirhli: EnemyDef = {
  id: 'zirhli',
  hp: 140,
  radius: 0.55,
  speeds: { patrol: 1.1, investigate: 1.8, chase: 3 },
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: ['heavy-chop'],
  // In priority order. Too heavy to tend lamps.
  behaviours: [
    { id: 'startled' },
    { id: 'engage-melee' },
    { id: 'flank-hold' },
    { id: 'chase' },
    { id: 'discover-body' },
    { id: 'search' },
    { id: 'investigate' },
    { id: 'patrol' },
  ],
  animset: 'guard',
  model: 'zirhli',
  armour: { frontMultiplier: 0.2, arcDeg: 180 },
  takedownNeedsDarkBack: true,
  turnAlertDeg: 120,
  stepHeardM: 9,
  xp: 70,
};

export default zirhli;
