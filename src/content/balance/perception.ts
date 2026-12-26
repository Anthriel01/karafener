/** Owner: engineer A. Values marked provisional are not fixed by DESIGN.md. */
import type { AlarmLadderBalance, LampBalance, LightBalance, PerceptionBalance } from '../../sim/contracts/balance';

// With these four numbers a street lamp is lit out to ~4 m and has a ~0.4 m twilight rim.
export const light: LightBalance = {
  cellSize: 0.25,
  twilightThreshold: 0.15, // provisional
  litThreshold: 0.5, // provisional
  movingLightHz: 10,
  falloffCore: 0.65, // provisional
};

export const lamp: LampBalance = {
  wicks: 3,
  relightMs: 4000,
  radius: 4.8, // provisional
};

export const perception: PerceptionBalance = {
  bandWeight: [0, 0.5, 1],
  sneakMultiplier: 0.55,
  focusDeg: 60,
  focusRange: 11,
  peripheralDeg: 150,
  peripheralRange: 5,
  darkContactRange: 1.3,
  fillMsLit: 600,
  fillMsTwilight: 1800,
  fillReferenceM: 5,
  startleMs: 400,
  secondStartleMs: 250,
  lostToSearchingMs: 4000,
  searchingMs: 10000,
  uneasyMs: 8000, // provisional
  shoutRadius: 9,
  maxAttackers: 2,
  updateHz: 10,
  // Everything below is provisional.
  nearM: 1.5,
  nearMultiplier: 2,
  farMultiplier: 0.4,
  peripheralRate: 0.6,
  peripheralCap: 0.6,
  contactFillMs: 900,
  lowCoverReach: 1.2,
  suspiciousAt: 0.2,
  decayPerSec: 0.35,
  decayDelayMs: 700,
  uneasyFill: 1.2,
  searchingFill: 1.4,
  footstepRadius: 4,
  wallMuffle: 0.5,
  noiseBump: 0.35,
  footstepBump: 0.2,
  noiseCap: 0.75,
  ai: {
    turnCalm: 3.5,
    turnAlert: 7,
    walkFacingDeg: 75,
    hesitateMs: 600,
    lookAroundMs: 2600,
    searchPoints: 3,
    searchRadius: 3.5,
    flankRadius: 3,
    tokenRestMs: 500,
    rangedKeep: 9,
    rangedCloseM: 3.5,
    rangedFleeM: 3,
    aimLockMs: 250,
    dryWickRelightMs: 7000,
    repathMs: 350,
    pathsPerTick: 3,
  },
  // 4 steps of 0.65 m at patrol pace: a strike every 1.86 s.
  staff: { steps: 4, stepM: 0.65, missedMs: 12000, earshotM: 14 },
  rope: { reachM: 1.2, arrowM: 0.35, noiseM: 12 },
  screen: { latticeSightM: 3, tearNoiseM: 4 },
  curfew: { minEmbers: 3, safeM: 6, quietMs: 3000, walkSpeed: 2.4, warnMs: [20000, 8000] },
};

export const alarmLadder: AlarmLadderBalance = {
  windowMs: 45000,
  respondersByStep: [1, 2],
  summon: { atStep: 3, def: 'fenerci' },
};
