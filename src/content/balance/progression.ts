/** Owner: engineer B. */
import type { ProgressionBalance } from '../../sim/contracts/balance';

export const progression: ProgressionBalance = {
  xp: { minutesCap: 6, minutesSpan: 4, decay: 0.88, xpPerMinute: 100, roundTo: 5 },
  cardsPerLevel: 2,
  // Story order (V1-V3 §1); `app/route` walks the same rooms, and a test holds the two together.
  rooms: [
    'gumruk-sokak', 'gumruk-avlu', 'gumruk-esik', 'yaghane', 'siginak',
    'tuz-rampa', 'tuz-setler', 'tuz-ambar', 'gumruk-vardiya',
    'dokum-avlu', 'dokum-oluk', 'dokum-potahane', 'canhane',
    'saray-bahce', 'saray-atolye', 'perde-sahnesi',
  ],
  maxPowerGain: 0.22,
  powerGainLevels: 12,
  rewards: { lamp: 15, room: 100, secret: 50 }, // provisional
  // Level 6-7 at the boss: rooms pay 1350; the lamps, enemies and secrets of the three rooms add 280-520.
  // Later rooms pay `rewards.room`; the two palace rooms a little more, so the last boss is met near level 13.
  roomXp: { 'gumruk-sokak': 300, 'gumruk-avlu': 550, 'gumruk-esik': 500, 'saray-bahce': 150, 'saray-atolye': 150 },
  checkpointRadiusM: 1.5, // provisional
  secretRadiusM: 1.5, // provisional
  respawnMaxMs: 2000,
  bossRetryMaxMs: 8000,
  echo: { embers: 3, bossMendCharges: 3, maxStacked: 6, windowMs: 3000, safeEnemyM: 3 },
};
