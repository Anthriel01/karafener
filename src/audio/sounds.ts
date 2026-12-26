/**
 * The sound bank as data. `files` are names under assets/audio (one is picked at random),
 * `volume` is the linear gain (every file is peak-normalised), `vary` the ± playback-rate spread.
 */
export interface SoundDef {
  files: readonly string[];
  volume: number;
  vary?: number;
  /** Fixed playback rate (pitch) on top of the variation. */
  rate?: number;
  /** Most copies at once. */
  voices?: number;
  /** Shortest gap between two starts, ms. */
  gapMs?: number;
  /** Dips the music while it sounds: 0..1 amount. */
  duck?: number;
}

const numbered = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}-${i + 1}`);

export const SOUNDS = {
  'step-stone': { files: numbered('step-stone', 4), volume: 0.5, vary: 0.08, gapMs: 90 },
  'step-wood': { files: numbered('step-wood', 4), volume: 0.34, vary: 0.08, gapMs: 90 },
  'step-soft': { files: numbered('step-soft', 3), volume: 0.12, vary: 0.1, gapMs: 120 },
  'guard-step': { files: numbered('step-stone', 4), volume: 0.34, rate: 0.82, vary: 0.06, gapMs: 120 },
  swing: { files: numbered('swing', 3), volume: 0.4, vary: 0.08 },
  'swing-heavy': { files: numbered('swing', 3), volume: 0.5, rate: 0.68, vary: 0.05 },
  hit: { files: numbered('hit', 2), volume: 0.7, vary: 0.06 },
  block: { files: numbered('block', 2), volume: 0.55, vary: 0.05 },
  takedown: { files: ['takedown'], volume: 0.7 },
  'bow-draw': { files: ['bow-draw'], volume: 0.45, vary: 0.05 },
  'bow-shoot': { files: ['bow-shoot'], volume: 0.6, vary: 0.05 },
  'arrow-land': { files: ['arrow-land'], volume: 0.55, vary: 0.08 },
  absorb: { files: ['absorb'], volume: 0.75, vary: 0.04, duck: 0.3 },
  snuff: { files: ['absorb'], volume: 0.5, rate: 1.2 },
  relight: { files: ['relight'], volume: 0.6 },
  dash: { files: ['dash'], volume: 0.5, vary: 0.07 },
  mend: { files: ['mend'], volume: 0.6 },
  alert: { files: numbered('alert', 3), volume: 0.7, vary: 0.05, voices: 2, gapMs: 500, duck: 0.35 },
  shout: { files: ['shout'], volume: 0.6, voices: 1, gapMs: 900 },
  murmur: { files: numbered('murmur', 2), volume: 0.32, vary: 0.08, voices: 1, gapMs: 1500 },
  hurt: { files: numbered('hurt', 2), volume: 0.45, vary: 0.08, voices: 2 },
  die: { files: ['die'], volume: 0.55, vary: 0.05 },
  'player-hurt': { files: ['player-hurt'], volume: 0.85, vary: 0.05, duck: 0.5 },
  'crossbow-shoot': { files: ['crossbow-shoot'], volume: 0.65, vary: 0.04 },
  'crossbow-hit': { files: ['crossbow-hit'], volume: 0.5, vary: 0.06 },
  heartbeat: { files: ['heartbeat'], volume: 0.5, voices: 1 },
  'ui-move': { files: ['ui-move'], volume: 0.3, vary: 0.06, gapMs: 60 },
  'ui-confirm': { files: ['ui-confirm'], volume: 0.45, gapMs: 80 },
  'ui-back': { files: ['ui-back'], volume: 0.4, gapMs: 80 },
  'ui-open': { files: ['ui-open'], volume: 0.45, gapMs: 120 },
  'level-up': { files: ['level-up'], volume: 0.55, duck: 0.4 },
  'boss-phase': { files: ['boss-phase'], volume: 0.75, duck: 0.6 },
  'boss-sweep': { files: ['boss-sweep'], volume: 0.7, vary: 0.04 },
  'boss-slam': { files: ['boss-slam'], volume: 0.75, vary: 0.04 },
  'boss-fire': { files: ['boss-fire'], volume: 0.7 },
  'boss-throw': { files: ['boss-throw'], volume: 0.7 },
  door: { files: ['door'], volume: 0.5 },
  echo: { files: ['echo'], volume: 0.5 },
  'hit-heavy': { files: numbered('hit', 2), volume: 0.9, rate: 0.74, vary: 0.04, duck: 0.25 },
  extinguish: { files: ['absorb'], volume: 0.9, rate: 0.7, duck: 0.6 },
  'mend-done': { files: ['relight'], volume: 0.32, rate: 1.3 },
  'hazard-warn': { files: ['boss-throw'], volume: 0.5, rate: 1.35 },
  'boss-lost': { files: numbered('murmur', 2), volume: 0.65, rate: 0.68, voices: 1 },
  checkpoint: { files: ['ui-open'], volume: 0.32, rate: 0.8 },
  death: { files: ['death'], volume: 0.8, voices: 1, duck: 0.9 },
} as const satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SOUNDS;

export const LOOPS = {
  'music-calm': 0.55,
  'music-searching': 0.5,
  'music-alerted': 0.45,
  'music-boss': 0.5,
  'music-ending': 0.6,
  'amb-harbour': 0.5,
  'amb-fire': 0.35,
} as const;

export type LoopId = keyof typeof LOOPS;
