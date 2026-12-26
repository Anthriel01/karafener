/** Owner: engineer B. */
import type { ProgressionBalance } from '../../sim/contracts/balance';

export const progression: ProgressionBalance = {
  xp: { minutesCap: 6, minutesSpan: 4, decay: 0.88, xpPerMinute: 100, roundTo: 5 },
  cardsPerLevel: 2,
  maxPowerGain: 0.22,
  powerGainLevels: 12,
  rewards: { lamp: 15, room: 100, secret: 50 }, // provisional
  respawnMaxMs: 2000,
  bossRetryMaxMs: 8000,
  echo: { embers: 1, bossMendCharges: 1, maxStacked: 3 },
};
