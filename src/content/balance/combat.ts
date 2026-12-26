/** Owner: engineer B. */
import type { ArrowBalance, CombatBalance, DashBalance, LanternBalance, MendBalance } from '../../sim/contracts/balance';

const lightHit = { windupMs: 100, activeMs: 50, recoverMs: 180, damage: 12, hitstopMs: 60 };

export const combat: CombatBalance = {
  inputBufferMs: 150,
  daggers: [lightHit, lightHit, { windupMs: 230, activeMs: 70, recoverMs: 300, damage: 20, hitstopMs: 120 }],
  // A takedown is lethal; the damage value only needs to exceed any enemy's hp.
  takedown: { windupMs: 130, activeMs: 40, recoverMs: 200, damage: 999, hitstopMs: 140 },
  guardStrike: { windupMs: 420, activeMs: 70, recoverMs: 380, damage: 25, hitstopMs: 80 }, // hitstop provisional
  frontBlocksWhenLit: 2,
};

export const arrow: ArrowBalance = {
  minDamage: 25,
  maxDamage: 60,
  drawMs: 1000,
  emberCost: 1,
  lightMs: 6000,
  lightRadius: 2.5,
};

export const dash: DashBalance = {
  distance: 3.0,
  darkDistance: 4.2,
  durationMs: 200, // provisional
  iframeMs: 250,
  staminaCost: 35,
  staminaMax: 100,
  staminaRegenPerSec: 30,
};

export const mend: MendBalance = {
  holdMs: 1200,
  emberCost: 1,
  heal: 25,
  chargesPerRest: 4,
};

export const lantern: LanternBalance = {
  emberCap: 3,
  startEmbers: 0, // provisional
  revealThreshold: 3,
  emberPerLamp: 1,
  absorbRange: 6,
};
