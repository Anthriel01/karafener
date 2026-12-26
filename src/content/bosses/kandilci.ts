/** Kandilci: "he lights it, you swallow it" (DESIGN §6, V0-CONTENT). */
import type { BossDef, MechanicRef } from '../../sim/contracts/content';
import { balance } from '../balance';
import { actorStrings } from '../strings/actors';

const b = balance.boss.kandilci;
const { focusDeg, focusRange, peripheralDeg, peripheralRange } = balance.perception;
const [second, third] = b.phaseThresholds;

const opening = ['kandilci-sweep', 'kandilci-thrust', 'kandilci-whip-lead', 'kandilci-ember'];
const middle = [...opening, 'kandilci-oil', 'kandilci-lantern'];
const last = [...middle, 'kandilci-scan'];

const relight = (count: number): MechanicRef => ({
  id: 'relight-arena',
  cfg: { count, heatMs: b.heatMs, minIntervalMs: b.relightMinIntervalMs, reachM: 2.2 },
});
const flail: MechanicRef = {
  id: 'lose-sight-flail',
  cfg: {
    attackId: 'kandilci-blind',
    loseSightMs: b.loseSightMs,
    firstDaggerMultiplier: b.firstDaggerMultiplier,
    armorBreakMs: b.armorBreakMs,
    reachM: 2,
    repeatMs: 3000,
  },
};
const oil: MechanicRef = { id: 'oil-ignite', cfg: { attackId: 'kandilci-oil', delayMs: 900, lightMs: 4000 } };
const ignite: MechanicRef = {
  id: 'self-ignite',
  cfg: {
    staggerHits: b.selfIgniteStaggerHits,
    staggerMs: b.selfIgniteStaggerMs,
    windowMs: b.selfIgniteWindowMs,
    lightRadius: b.selfIgniteRadius,
  },
};
const scan: MechanicRef = { id: 'light-sweep', cfg: { attackId: 'kandilci-scan', degrees: 270 } };

const kandilci: BossDef = {
  id: 'kandilci',
  name: actorStrings.kandilci,
  hp: b.hp,
  radius: 0.6,
  speeds: { patrol: 1.6, investigate: 2.2, chase: 3.0 }, // provisional
  vision: { focusDeg, focusRange, peripheralDeg, peripheralRange },
  attacks: [...last, 'kandilci-whip', 'kandilci-blind'],
  behaviours: [{ id: 'idle' }],
  animset: 'kandilci',
  model: 'kandilci',
  xp: 0,
  unflinching: true,
  noTakedown: true,
  projectileDamageMultiplier: b.arrowDamageMultiplier,
  litDamageMultiplier: b.litDamageMultiplier,
  attackGapMs: b.attackGapMs,
  phases: [
    { atHpFraction: 1, attacks: opening, mechanics: [flail, relight(1)] },
    { atHpFraction: second ?? 0.66, attacks: middle, mechanics: [oil, flail, relight(2)] },
    // Its own fire is the last lamp of the arena, so nothing is relit any more.
    { atHpFraction: third ?? 0.3, attacks: last, mechanics: [ignite, scan, oil, flail] },
  ],
};

export default kandilci;
