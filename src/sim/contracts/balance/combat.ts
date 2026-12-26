/** Owner: engineer B (combat, projectiles, abilities). */
export interface AttackTiming {
  windupMs: number;
  activeMs: number;
  recoverMs: number;
  damage: number;
  hitstopMs: number;
}

export interface CombatBalance {
  /** How long an early press is remembered. */
  inputBufferMs: number;
  /** The three-hit dagger combo. */
  daggers: readonly [AttackTiming, AttackTiming, AttackTiming];
  takedown: AttackTiming;
  guardStrike: AttackTiming;
  /** Frontal dagger hits an alerted, lit guard blocks. */
  frontBlocksWhenLit: number;
}

export interface ArrowBalance {
  minDamage: number;
  maxDamage: number;
  drawMs: number;
  emberCost: number;
  lightMs: number;
  lightRadius: number; // m
}

export interface DashBalance {
  distance: number; // m
  darkDistance: number; // m
  durationMs: number;
  iframeMs: number;
  staminaCost: number;
  staminaMax: number;
  staminaRegenPerSec: number;
}

export interface MendBalance {
  holdMs: number;
  emberCost: number;
  heal: number;
  chargesPerRest: number;
}

export interface LanternBalance {
  emberCap: number;
  startEmbers: number;
  /** Carrying this many or more makes darkness count as twilight. */
  revealThreshold: number;
  emberPerLamp: number;
  absorbRange: number; // m
}
