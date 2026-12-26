/** Owner: engineer A (light, perception, nav, ai). */
export interface LightBalance {
  cellSize: number; // m
  /** Intensity at or above which a cell is twilight / lit. */
  twilightThreshold: number;
  litThreshold: number;
  /** Update rate for moving lights, Hz. */
  movingLightHz: number;
}

export interface LampBalance {
  wicks: number;
  relightMs: number;
  /** Default street lamp light radius, m. */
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
}

export interface AlarmLadderBalance {
  /** Snuffs within this window climb the ladder, ms. */
  windowMs: number;
  /** Guards sent per step (1st, 2nd, …); the last entry repeats. */
  respondersByStep: readonly number[];
}
