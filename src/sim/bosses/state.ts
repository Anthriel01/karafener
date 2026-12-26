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
  nextAttackMs: 0,
  wasBusy: false,
  path: { points: [] as { x: number; z: number }[], repathMs: 0, goal: null as { x: number; z: number } | null },
}));
