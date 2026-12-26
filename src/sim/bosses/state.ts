/** The boss brain: what the phase machine, the attack selector and the mechanics share. */
import { defineStateKey } from '../../core/stateBag';

export const brainKey = defineStateKey('boss', () => ({
  /** Phase whose mechanics are running; -1 before the first tick. */
  phase: -1,
  clockMs: 0,
  /** Once the fight has started it does not stop. */
  engaged: false,
  /** Lost the player in the dark: walks to the trace, does not attack it. */
  lost: false,
  /** Set by the mechanic that drives the body this tick. */
  claimed: false,
  /** Player hits taken, counted for mechanics. */
  hits: 0,
  /** Attacks chosen, oldest first. */
  history: [] as string[],
  usedAtMs: new Map<string, number>(),
  /** Lamps the player swallowed since the mechanics last looked. */
  taken: [] as string[],
  nextAttackMs: 0,
  wasBusy: false,
  path: { points: [] as { x: number; z: number }[], repathMs: 0, goal: null as { x: number; z: number } | null },
}));

/** What a blind boss goes by. Written from `sound` events, read by its mechanics. */
export const earsKey = defineStateKey('boss:ears', () => ({
  /** The newest thing heard or felt, on the boss clock. */
  heard: null as { x: number; z: number; atMs: number } | null,
  /** A bell that rang and has not been taken up yet. */
  rung: null as { bellId: string; x: number; z: number } | null,
  /** While this runs nothing reaches it. */
  deafMs: 0,
  /** `brain.hits` already accounted for. */
  hitsSeen: 0,
}));
