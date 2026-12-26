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
  /** Attack ids of the combo, in order; the last one is the finisher. */
  combo: readonly string[];
  /** The next hit may start this far into the recovery, or this long after it. */
  chainFromRecoverMs: number;
  chainGraceMs: number;
  takedownId: string;
  /** Distance the victim of a takedown is seated at, m. */
  takedownAlignM: number;
  stun: { playerMs: number; lightMs: number; heavyMs: number; blockMs: number };
  blockHitstopMs: number;
  /** Hits at or above this damage count as heavy. */
  heavyDamageAt: number;
  noise: { hitM: number; takedownM: number; dashM: number; arrowM: number; echoArrowMultiplier: number };
  /** Card `karanlik-dis`. */
  darkBite: { bonus: number; cooldownMs: number };
  /** Card `koz-soken`. */
  emberBreakerStunMs: number;
}

export interface ArrowBalance {
  minDamage: number;
  maxDamage: number;
  drawMs: number;
  emberCost: number;
  lightMs: number;
  lightRadius: number; // m
  projectileId: string;
  /** A release earlier than this puts the arrow back. */
  minDrawMs: number;
  drawMoveScale: number;
  heightM: number;
}

export interface DashBalance {
  distance: number; // m
  darkDistance: number; // m
  durationMs: number;
  iframeMs: number;
  staminaCost: number;
  staminaMax: number;
  staminaRegenPerSec: number;
  /** Card `is-perdesi`: the dark stain left where the step began. */
  shade: { ms: number; radius: number };
}

export interface MendBalance {
  holdMs: number;
  emberCost: number;
  heal: number;
  chargesPerRest: number;
  moveScale: number;
}

export interface LanternBalance {
  emberCap: number;
  startEmbers: number;
  /** Carrying this many or more makes darkness count as twilight. */
  revealThreshold: number;
  emberPerLamp: number;
  absorbRange: number; // m
}
