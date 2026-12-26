/** Owner: engineer B. Values marked provisional are not fixed by DESIGN.md / V0-CONTENT.md. */
import type { ArrowBalance, CombatBalance, DashBalance, LanternBalance, MendBalance } from '../../sim/contracts/balance';

const lightHit = { windupMs: 100, activeMs: 50, recoverMs: 180, damage: 12, hitstopMs: 60 };

export const combat: CombatBalance = {
  inputBufferMs: 150,
  daggers: [lightHit, lightHit, { windupMs: 230, activeMs: 70, recoverMs: 300, damage: 20, hitstopMs: 120 }],
  // A takedown is lethal; the damage value only needs to exceed any enemy's hp.
  takedown: { windupMs: 130, activeMs: 40, recoverMs: 200, damage: 999, hitstopMs: 140 },
  guardStrike: { windupMs: 420, activeMs: 70, recoverMs: 380, damage: 25, hitstopMs: 80 }, // hitstop provisional
  frontBlocksWhenLit: 2,
  combo: ['dagger-1', 'dagger-2', 'dagger-3'],
  chainFromRecoverMs: 80, // provisional
  chainGraceMs: 300, // provisional
  takedownId: 'takedown',
  takedownAlignM: 0.8, // provisional
  stun: { playerMs: 220, lightMs: 200, heavyMs: 400, blockMs: 200 }, // provisional
  blockHitstopMs: 60, // provisional
  heavyDamageAt: 20,
  noise: { hitM: 6, takedownM: 3, dashM: 2.5, arrowM: 6, echoArrowMultiplier: 1.5 }, // radii provisional
  darkBite: { bonus: 0.3, cooldownMs: 5000 },
  emberBreakerStunMs: 800,
};

export const arrow: ArrowBalance = {
  minDamage: 25,
  maxDamage: 60,
  drawMs: 1000,
  emberCost: 1,
  lightMs: 6000,
  lightRadius: 2.5,
  projectileId: 'ember-arrow',
  minDrawMs: 150, // provisional
  drawMoveScale: 0.5, // provisional
  heightM: 1.2,
};

export const dash: DashBalance = {
  distance: 3.0,
  darkDistance: 4.2,
  durationMs: 200, // provisional
  iframeMs: 250,
  staminaCost: 35,
  staminaMax: 100,
  staminaRegenPerSec: 30,
  shade: { ms: 1500, radius: 1.5 },
};

export const mend: MendBalance = {
  // Long and few: a mend is a moment to be chosen (docs/BALANCE.md).
  holdMs: 2000,
  emberCost: 1,
  heal: 55,
  chargesPerRest: 3,
  moveScale: 0.35, // provisional
};

export const lantern: LanternBalance = {
  emberCap: 3,
  startEmbers: 0, // provisional
  revealThreshold: 3,
  emberPerLamp: 1,
  absorbRange: 6,
};
