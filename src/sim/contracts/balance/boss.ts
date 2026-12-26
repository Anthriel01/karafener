/** Owner: engineer B (bosses). */
export interface KandilciBalance {
  hp: number;
  lightDamage: number;
  heavyDamage: number;
  /** Damage-taken multiplier while lit (1 in darkness). */
  litDamageMultiplier: number;
  arena: { w: number; d: number }; // m
  cornerLamps: number;
  cauldrons: number;
  /** Heating the pipe before relighting, ms. */
  heatMs: number;
  relightMinIntervalMs: number;
  /** hp fractions where phases 2 and 3 start; hp is locked at each threshold. */
  phaseThresholds: readonly number[];
  selfIgniteStaggerHits: number;
  selfIgniteWindowMs: number;
  /** Unseen in darkness this long, the boss loses the player. */
  loseSightMs: number;
  firstDaggerMultiplier: number;
  armorBreakMs: number;
  /** Keeps arrows alone from ever being enough (24 embers x full draw stays under `hp`). */
  arrowDamageMultiplier: number;
  /** Pause between two attacks, ms. */
  attackGapMs: number;
  selfIgniteStaggerMs: number;
  selfIgniteRadius: number; // m
}

export interface BossBalance {
  kandilci: KandilciBalance;
}
