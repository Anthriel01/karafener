/** Owner: engineer B (progression). */
export interface ProgressionBalance {
  /** minutes(n) = minutesCap - minutesSpan * decay^(n-1); XP(n) = xpPerMinute * minutes(n). */
  xp: { minutesCap: number; minutesSpan: number; decay: number; xpPerMinute: number; roundTo: number };
  cardsPerLevel: number;
  /** Upper bound of raw power gained from cards by `powerGainLevels`. */
  maxPowerGain: number;
  powerGainLevels: number;
  /** One-time XP rewards. A slipped-past guard pays the same as a neutralised one (EnemyDef.xp). */
  rewards: { lamp: number; room: number; secret: number };
  /** Death to control, ms. */
  respawnMaxMs: number;
  bossRetryMaxMs: number;
  echo: { embers: number; bossMendCharges: number; maxStacked: number };
}
