/**
 * The death moment's clock (DESIGN §11): helpless first, then straight back in. Pure; the app feeds
 * the values to the renderer and the screen.
 */
export const DEATH = {
  totalMs: 2800,
  /** A later death in the same room plays the same scene in this long. */
  againMs: 1700,
  /** Any key skips from here on. */
  skipAfterMs: 400,
  /** The world turns heavy: the sim crawls until here. */
  slowUntilMs: 450,
  slowRate: 0.25,
  darkFromMs: 450,
  darkToMs: 1100,
  wordFromMs: 900,
  wordFullMs: 1700,
  holdToMs: 2300,
} as const;

export interface DeathStage {
  /** Speed of the sim, 0 when it stands still. */
  simRate: number;
  /** 0..1: how many lights have gone out; the killer's is the last. */
  dark: number;
  /** Opacity of the word. */
  word: number;
  /** 0..1: the rest sinks into ink before the lantern comes back. */
  black: number;
}

const span = (ms: number, from: number, to: number) => Math.min(1, Math.max(0, (ms - from) / (to - from)));
/** Slow at both ends: nothing in this moment jerks. */
const ease = (v: number) => v * v * (3 - 2 * v);

export function deathStage(ms: number): DeathStage {
  const out = ease(span(ms, DEATH.holdToMs, DEATH.totalMs));
  return {
    simRate: ms < DEATH.slowUntilMs ? DEATH.slowRate : 0,
    dark: ease(span(ms, DEATH.darkFromMs, DEATH.darkToMs)),
    word: ease(span(ms, DEATH.wordFromMs, DEATH.wordFullMs)) * (1 - out),
    black: out,
  };
}
