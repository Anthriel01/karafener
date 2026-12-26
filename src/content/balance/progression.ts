/** Owner: engineer B. */
import type { ProgressionBalance } from '../../sim/contracts/balance';

export const progression: ProgressionBalance = {
  xp: { minutesCap: 6, minutesSpan: 4, decay: 0.88, xpPerMinute: 100, roundTo: 5 },
  cardsPerLevel: 2,
  maxPowerGain: 0.22,
  powerGainLevels: 12,
  rewards: { lamp: 15, room: 100, secret: 50 }, // provisional
  // Level 6-7 at the boss: rooms pay 1350; the lamps, enemies and secrets of the three rooms add 280-520.
  roomXp: { 'gumruk-sokak': 300, 'gumruk-avlu': 550, 'gumruk-esik': 500 }, // provisional
  checkpointRadiusM: 1.5, // provisional
  secretRadiusM: 1.5, // provisional
  respawnMaxMs: 2000,
  bossRetryMaxMs: 8000,
  echo: { embers: 1, bossMendCharges: 1, maxStacked: 3, windowMs: 3000, safeEnemyM: 3 },
};
