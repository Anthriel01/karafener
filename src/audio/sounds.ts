/**
 * The sound bank as data. `files` are names under assets/audio (one is picked at random), `volume` is
 * the linear gain (every file sits at the same perceived loudness), `vary` the ± playback-rate spread.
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
  /** Length of that dip; default the length of the sound. */
  duckMs?: number;
  /** Fetched once the player has control, not with the title. */
  late?: boolean;
}

const numbered = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}-${i + 1}`);

export const SOUNDS = {
  'step-stone': { files: numbered('step-stone', 4), volume: 0.53, vary: 0.08, gapMs: 90 },
  'step-wood': { files: numbered('step-wood', 4), volume: 0.26, vary: 0.08, gapMs: 90 },
  'step-soft': { files: numbered('step-soft', 3), volume: 0.09, vary: 0.1, gapMs: 120 },
  'guard-step': { files: numbered('step-stone', 4), volume: 0.36, rate: 0.82, vary: 0.06, gapMs: 120 },
  swing: { files: numbered('swing', 3), volume: 0.41, vary: 0.08 },
  'swing-heavy': { files: numbered('swing', 3), volume: 0.51, rate: 0.68, vary: 0.05 },
  hit: { files: numbered('hit', 2), volume: 0.80, vary: 0.06 },
  block: { files: numbered('block', 2), volume: 0.39, vary: 0.05 },
  takedown: { files: ['takedown'], volume: 1.00 },
  'bow-draw': { files: ['bow-draw'], volume: 0.54, vary: 0.05 },
  'bow-shoot': { files: ['bow-shoot'], volume: 0.56, vary: 0.05 },
  'arrow-land': { files: ['arrow-land'], volume: 0.36, vary: 0.08 },
  // A lamp is a small thing: a light, short dip and no silence before it.
  absorb: { files: ['absorb'], volume: 0.72, vary: 0.04, duck: 0.2, duckMs: 400 },
  snuff: { files: ['absorb'], volume: 0.48, rate: 1.2 },
  relight: { files: ['relight'], volume: 0.52 },
  dash: { files: ['dash'], volume: 0.38, vary: 0.07 },
  mend: { files: ['mend'], volume: 0.30 },
  alert: { files: numbered('alert', 3), volume: 0.88, vary: 0.05, voices: 2, gapMs: 500, duck: 0.35 },
  shout: { files: ['shout'], volume: 1.00, voices: 1, gapMs: 900 },
  murmur: { files: numbered('murmur', 2), volume: 0.48, vary: 0.08, voices: 1, gapMs: 1500 },
  hurt: { files: numbered('hurt', 2), volume: 0.50, vary: 0.08, voices: 2 },
  die: { files: ['die'], volume: 0.58, vary: 0.05 },
  'player-hurt': { files: ['player-hurt'], volume: 1.00, vary: 0.05, duck: 0.5 },
  'crossbow-shoot': { files: ['crossbow-shoot'], volume: 0.68, vary: 0.04 },
  'crossbow-hit': { files: ['crossbow-hit'], volume: 0.53, vary: 0.06 },
  heartbeat: { files: ['heartbeat'], volume: 0.50, voices: 1 },
  // Kept even and steady: what is heard is when it stops.
  staff: { files: numbered('staff', 4), volume: 0.47, vary: 0.02, voices: 3, gapMs: 120, late: true },
  'lamp-cut': { files: ['lamp-cut'], volume: 0.71, vary: 0.03, late: true },
  'screen-torn': { files: ['screen-torn'], volume: 0.61, vary: 0.05, late: true },
  deflect: { files: numbered('deflect', 2), volume: 0.68, vary: 0.06, late: true },
  'armour-step': { files: numbered('armour-step', 3), volume: 0.36, vary: 0.06, gapMs: 120, late: true },
  'armour-ready': { files: ['armour-ready'], volume: 0.91, vary: 0.04, late: true },
  curfew: { files: ['curfew'], volume: 0.64, voices: 1, duck: 0.3, late: true },
  'curfew-final': { files: ['curfew-final'], volume: 1.00, voices: 1, duck: 0.5, late: true },
  'hammer-raise': { files: ['hammer-raise'], volume: 0.45, voices: 2, late: true },
  // The blow that covers a step: it has to be unmistakable.
  hammer: { files: ['hammer'], volume: 1.00, voices: 2, gapMs: 150, late: true },
  'hammer-broken': { files: ['hammer-broken'], volume: 1.00, late: true },
  pipe: { files: numbered('pipe', 2), volume: 0.51, vary: 0.05, voices: 2, gapMs: 600, late: true },
  handbell: { files: ['handbell'], volume: 0.63, voices: 1, gapMs: 900, late: true },
  'handbell-step': { files: ['handbell'], volume: 0.10, rate: 1.15, vary: 0.04, voices: 1, gapMs: 900, late: true },
  'bell-low': { files: ['bell-low'], volume: 0.90, voices: 2, duck: 0.3, late: true },
  'bell-mid': { files: ['bell-mid'], volume: 0.88, voices: 2, duck: 0.3, late: true },
  'bell-high': { files: ['bell-high'], volume: 0.91, voices: 2, duck: 0.3, late: true },
  'bell-dull': { files: ['bell-dull'], volume: 0.56, vary: 0.03, late: true },
  'bell-crack': { files: ['bell-crack'], volume: 0.71, late: true },
  'bell-mend': { files: ['bell-high'], volume: 0.26, rate: 1.25, voices: 1, late: true },
  toll: { files: ['toll'], volume: 1.00, voices: 1, duck: 0.55, late: true },
  // The finale: a city lamp closing, hardly there.
  'lamp-out': { files: ['absorb'], volume: 0.14, rate: 1.1, vary: 0.05, voices: 4, gapMs: 100 },
  'shade-out': { files: ['absorb'], volume: 0.33, rate: 1.5, voices: 2 },
  'shade-in': { files: ['breath'], volume: 0.35, rate: 0.85, voices: 1 },
  // Curtain and puppet strings.
  billow: { files: ['billow'], volume: 0.58, voices: 1, late: true },
  puppet: { files: ['puppet'], volume: 0.68, vary: 0.05, voices: 2, late: true },
  tangle: { files: ['screen-torn'], volume: 0.35, rate: 1.5, late: true },
  wave: { files: ['boss-slam'], volume: 0.87, rate: 0.7, voices: 2 },
  'zemheri-chill': { files: ['frost-breath'], volume: 0.42, voices: 1, late: true },
  // The karakoncolos: nothing else in the game breathes like this.
  'zemheri-near': { files: ['karakoncolos'], volume: 1.00, voices: 1, late: true },
  'zemheri-gone': { files: ['karakoncolos-gone'], volume: 0.57, voices: 1, late: true },
  'lantern-pulse': { files: ['lantern-pulse'], volume: 0.17, voices: 1 },
  'ui-move': { files: ['ui-move'], volume: 0.12, vary: 0.06, gapMs: 60 },
  'ui-confirm': { files: ['ui-confirm'], volume: 0.52, gapMs: 80 },
  'ui-back': { files: ['ui-back'], volume: 0.42, gapMs: 80 },
  'ui-open': { files: ['ui-open'], volume: 0.22, gapMs: 120 },
  'level-up': { files: ['level-up'], volume: 0.89, duck: 0.4 },
  'boss-phase': { files: ['boss-phase'], volume: 1.00, duck: 0.6 },
  'boss-sweep': { files: ['boss-sweep'], volume: 0.80, vary: 0.04 },
  'boss-slam': { files: ['boss-slam'], volume: 0.94, vary: 0.04 },
  'boss-fire': { files: ['boss-fire'], volume: 0.52 },
  'boss-throw': { files: ['boss-throw'], volume: 1.00 },
  door: { files: ['door'], volume: 0.57 },
  // The store's shutter going up: the door, lower and heavier.
  shutter: { files: ['door'], volume: 0.75, rate: 0.68, vary: 0.03, voices: 1 },
  echo: { files: ['echo'], volume: 0.64 },
  'hit-heavy': { files: numbered('hit', 2), volume: 1.00, rate: 0.74, vary: 0.04, duck: 0.25 },
  extinguish: { files: ['absorb'], volume: 0.86, rate: 0.7, duck: 0.6 },
  'mend-done': { files: ['relight'], volume: 0.28, rate: 1.3 },
  'hazard-warn': { files: ['boss-throw'], volume: 0.75, rate: 1.35 },
  'boss-lost': { files: numbered('murmur', 2), volume: 0.98, rate: 0.68, voices: 1 },
  checkpoint: { files: ['ui-open'], volume: 0.16, rate: 0.8 },
  'death-low': { files: ['death-low'], volume: 0.88, voices: 1 },
  breath: { files: ['breath'], volume: 0.77, voices: 1, vary: 0.04 },
  'death-bell': { files: ['death-bell'], volume: 0.64, voices: 1 },
  secret: { files: ['echo'], volume: 0.83, rate: 1.25 },
  'boss-final': { files: ['boss-phase'], volume: 1.00, rate: 0.72 },
  // Watchmen's voices: most changes of mind are only these.
  'voice-mutter': { files: numbered('murmur', 2), volume: 0.63, vary: 0.06, voices: 1, gapMs: 700 },
  'voice-ask': { files: numbered('murmur', 2), volume: 0.63, rate: 1.18, vary: 0.04, voices: 1, gapMs: 700 },
  'voice-tired': { files: numbered('murmur', 2), volume: 0.51, rate: 0.84, vary: 0.04, voices: 1, gapMs: 700 },
} as const satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SOUNDS;

export const LOOPS = {
  'music-calm': 0.55,
  'music-searching': 0.5,
  'music-alerted': 0.45,
  'music-boss': 0.5,
  'music-ending': 0.6,
  'music-tuz': 0.55,
  'music-tuz-tense': 0.5,
  'music-dokum': 0.5,
  'music-dokum-tense': 0.45,
  'music-saray': 0.55,
  'music-saray-tense': 0.45,
  'music-canci': 0.55,
  'music-canci-fight': 0.55,
  'music-hayali': 0.55,
  'music-hayali-fight': 0.5,
  'amb-harbour': 0.5,
  'amb-fire': 0.35,
  'amb-cave': 0.45,
  'amb-foundry': 0.4,
  'amb-garden': 0.5,
} as const;

export type LoopId = keyof typeof LOOPS;

/** Loop length, seconds, of the layers that must stay in step: each starts where the clock says. */
export const IN_STEP: Partial<Record<LoopId, number>> = {
  'music-saray': 56.4706,
  'music-saray-tense': 56.4706,
};
