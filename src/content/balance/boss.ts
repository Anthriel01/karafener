/** Owner: engineer B. */
import type { BossBalance } from '../../sim/contracts/balance';

export const boss: BossBalance = {
  kandilci: {
    // Tuned with `npm run sim` (docs/BALANCE.md).
    hp: 850,
    lightDamage: 19,
    heavyDamage: 36,
    litDamageMultiplier: 0.1,
    arena: { w: 20, d: 16 },
    cornerLamps: 4,
    cauldrons: 2,
    heatMs: 1500,
    relightMinIntervalMs: 4000,
    phaseThresholds: [0.78, 0.5],
    selfIgniteStaggerHits: 3,
    selfIgniteWindowMs: 5000,
    loseSightMs: 2000,
    firstDaggerMultiplier: 2,
    armorBreakMs: 5000,
    // 60 full draw x 0.12: the ~83 embers of a five minute fight stay below 60 % of hp.
    arrowDamageMultiplier: 0.12,
    attackGapMs: 250,
    selfIgniteStaggerMs: 3000, // provisional
    selfIgniteRadius: 3.5, // provisional
  },
};
