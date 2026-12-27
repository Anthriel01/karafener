/** Owner: engineer B (progression). */
export interface ProgressionBalance {
  /** minutes(n) = minutesCap - minutesSpan * decay^(n-1); XP(n) = xpPerMinute * minutes(n). */
  xp: { minutesCap: number; minutesSpan: number; decay: number; xpPerMinute: number; roundTo: number };
  cardsPerLevel: number;
  /** The rooms in story order, each once: what a run has reached is judged by this. */
  rooms: readonly string[];
  /** Upper bound of raw power gained from cards by `powerGainLevels`. */
  maxPowerGain: number;
  powerGainLevels: number;
  /** One-time XP rewards. A slipped-past guard pays the same as a neutralised one (EnemyDef.xp). */
  rewards: { lamp: number; room: number; secret: number };
  /** Room-exit XP by level id; levels not listed pay `rewards.room`. */
  roomXp: Readonly<Record<string, number>>;
  checkpointRadiusM: number;
  secretRadiusM: number;
  /** Death to control, ms. */
  respawnMaxMs: number;
  bossRetryMaxMs: number;
  echo: {
    embers: number;
    bossMendCharges: number;
    maxStacked: number;
    /** How far back the last safe dark spot is looked for, ms. */
    windowMs: number;
    /** A dark spot is safe when no living enemy is this close, m. */
    safeEnemyM: number;
  };
}
