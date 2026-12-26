/** Owner: engineer B. */
import type { BossBalance } from '../../sim/contracts/balance';

export const boss: BossBalance = {
  kandilci: {
    hp: 1000,
    lightDamage: 18,
    heavyDamage: 34,
    litDamageMultiplier: 0.25,
    arena: { w: 20, d: 16 },
    cornerLamps: 4,
    cauldrons: 2,
    heatMs: 1500,
    relightMinIntervalMs: 6000,
    phaseThresholds: [0.66, 0.3],
    selfIgniteStaggerHits: 3,
    selfIgniteWindowMs: 5000,
    loseSightMs: 2000,
    firstDaggerMultiplier: 2,
    armorBreakMs: 5000,
    // 60 full draw x 0.12: the ~83 embers of a five minute fight stay below 60 % of hp.
    arrowDamageMultiplier: 0.12,
    attackGapMs: 500, // provisional
    selfIgniteStaggerMs: 3000, // provisional
    selfIgniteRadius: 3.5, // provisional
  },
};
