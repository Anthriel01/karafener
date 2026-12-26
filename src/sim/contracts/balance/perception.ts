/** Owner: engineer A (light, perception, nav, ai). */
export interface LightBalance {
  cellSize: number; // m
  /** Intensity at or above which a cell is twilight / lit. */
  twilightThreshold: number;
  litThreshold: number;
  /** Update rate for moving lights, Hz. */
  movingLightHz: number;
  /** Fraction of a light's radius that stays at full strength before the smooth falloff. */
  falloffCore: number;
}

export interface LampBalance {
  wicks: number;
  relightMs: number;
  /** Default street lamp light radius (where the light reaches zero), m. */
  radius: number;
}

export interface PerceptionBalance {
  /** Detection weight per band, indexed by LightBand. */
  bandWeight: readonly [number, number, number];
  sneakMultiplier: number;
  focusDeg: number;
  focusRange: number;
  peripheralDeg: number;
  peripheralRange: number;
  /** In darkness only this close contact is sensed, m. */
  darkContactRange: number;
  /** Time to a full meter in the focus cone at `fillReferenceM`, ms. */
  fillMsLit: number;
  fillMsTwilight: number;
  fillReferenceM: number;
  /** Window after turning alerted in which a hit stops the shout, ms. */
  startleMs: number;
  /** Window the second time for the same enemy; there is no third. */
  secondStartleMs: number;
  /** Alerted → searching after losing sight this long. */
  lostToSearchingMs: number;
  searchingMs: number;
  uneasyMs: number;
  shoutRadius: number; // m
  maxAttackers: number;
  /** Perception evaluations per second (suspicion itself integrates every tick). */
  updateHz: number;
  /** Distance multiplier of the fill rate at `nearM` and closer, and at the focus range. */
  nearM: number;
  nearMultiplier: number;
  farMultiplier: number;
  /** Peripheral vision: fill rate multiplier and the meter value it cannot exceed. */
  peripheralRate: number;
  peripheralCap: number;
  /** Time to a full meter from contact alone (in the dark, within `darkContactRange`), ms. */
  contactFillMs: number;
  /** Sneaking behind a low blocker hides when the blocker is this close to the player, m. */
  lowCoverReach: number;
  /** Meter value that turns an enemy suspicious. */
  suspiciousAt: number;
  /** Meter decay per second, after `decayDelayMs` without sight or sound. */
  decayPerSec: number;
  decayDelayMs: number;
  /** Fill multipliers for enemies that are already on edge. */
  uneasyFill: number;
  searchingFill: number;
  /** A running footstep is heard within this radius, m. */
  footstepRadius: number;
  /** Noise radius multiplier when a high blocker is between source and ear. */
  wallMuffle: number;
  /** Meter added per heard noise, and the value hearing cannot exceed. */
  noiseBump: number;
  footstepBump: number;
  noiseCap: number;
  ai: AiBalance;
  staff: StaffBalance;
  rope: RopeBalance;
  screen: ScreenBalance;
  curfew: CurfewBalance;
}

export interface CurfewBalance {
  /** A lantern this full marks a lamplighter. */
  minEmbers: number;
  /** Watchmen closer than this judge as always, m. */
  safeM: number;
  /** No swallowing, no striking for this long, ms. */
  quietMs: number;
  /** Faster than this is running, m/s. */
  walkSpeed: number;
  /** Warning strokes this long before the bell, ms, earliest first. */
  warnMs: readonly number[];
}

export interface ScreenBalance {
  /** Sight passes a lattice from closer than this, m. */
  latticeSightM: number;
  /** Noise of a tearing curtain, m. */
  tearNoiseM: number;
}

/** The watchman's staff: a strike every few steps, and what its silence does. */
export interface StaffBalance {
  steps: number;
  stepM: number;
  /** A neutralised watchman is missed after this long, ms, by a colleague this close, m. */
  missedMs: number;
  earshotM: number;
}

export interface RopeBalance {
  /** Dagger reach to a hung lamp, m. */
  reachM: number;
  /** An arrow passing this close cuts the rope, m. */
  arrowM: number;
  /** Noise of the falling lamp, m. */
  noiseM: number;
}

export interface AiBalance {
  /** Turn rates, radians per second. */
  turnCalm: number;
  turnAlert: number;
  /** A body only walks while it faces within this angle of its path, degrees. */
  walkFacingDeg: number;
  /** Pause between noticing something and walking towards it, ms. */
  hesitateMs: number;
  lookAroundMs: number;
  searchPoints: number;
  searchRadius: number; // m
  /** Distance at which a waiting attacker circles, m. */
  flankRadius: number;
  /** Pause after an own attack before the same enemy takes a token again, ms. */
  tokenRestMs: number;
  rangedKeep: number; // m
  rangedCloseM: number;
  rangedFleeM: number;
  /** The aim direction is locked for this long before the bolt leaves, ms. */
  aimLockMs: number;
  /** Relight time for a lamp snuffed with the dry-wick card, ms. */
  dryWickRelightMs: number;
  repathMs: number;
  /** Path searches allowed per tick across all actors. */
  pathsPerTick: number;
}

export interface AlarmLadderBalance {
  /** Snuffs within this window climb the ladder, ms. */
  windowMs: number;
  /** Guards sent per step (1st, 2nd, …); the last entry repeats. */
  respondersByStep: readonly number[];
  /** This many snuffs in the window also call an enemy of this def in through a door, once a room. */
  summon: { atStep: number; def: string };
}
