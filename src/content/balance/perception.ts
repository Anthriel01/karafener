/** Owner: engineer A. Values marked provisional are not fixed by DESIGN.md. */
import type { AlarmLadderBalance, LampBalance, LightBalance, PerceptionBalance } from '../../sim/contracts/balance';

export const light: LightBalance = {
  cellSize: 0.25,
  twilightThreshold: 0.25, // provisional
  litThreshold: 0.75, // provisional
  movingLightHz: 10,
};

export const lamp: LampBalance = {
  wicks: 3,
  relightMs: 4000,
  radius: 4.5, // provisional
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
};

export const alarmLadder: AlarmLadderBalance = {
  windowMs: 45000,
  respondersByStep: [1, 2], // v1 adds the lamp keeper at step 3
};
