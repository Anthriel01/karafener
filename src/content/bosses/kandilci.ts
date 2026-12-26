/** Sample boss definition; engineer B fills mechanics and the full attack set. */
import type { BossDef } from '../../sim/contracts/content';
import { balance } from '../balance';
import { actorStrings } from '../strings/actors';

const b = balance.boss.kandilci;
const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;
const [second, third] = b.phaseThresholds;
const attacks = ['kandilci-sweep', 'kandilci-slam'];

const kandilci: BossDef = {
  id: 'kandilci',
  name: actorStrings.kandilci,
  hp: b.hp,
  radius: 0.6,
  speeds: { patrol: 1.6, investigate: 2.2, chase: 3.0 }, // provisional
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks,
  behaviours: [{ id: 'idle' }],
  animset: 'guard',
  model: 'kandilci',
  xp: 0,
  litDamageMultiplier: b.litDamageMultiplier,
  phases: [
    { atHpFraction: 1, attacks, mechanics: [] },
    { atHpFraction: second ?? 0.66, attacks, mechanics: [] },
    { atHpFraction: third ?? 0.3, attacks, mechanics: [] },
  ],
};

export default kandilci;
