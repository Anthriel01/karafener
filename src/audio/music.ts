/**
 * Which music layer should play. An alarm hits at once, a search swells in slowly, falling tension
 * waits, so the music does not flap when a guard loses you for a moment. Pure.
 */
import type { Awareness } from '../sim/contracts/view';

export type MusicState = 'silent' | 'calm' | 'searching' | 'alerted' | 'bossCalm' | 'boss' | 'ending';
export type AudioMode = 'title' | 'playing' | 'paused' | 'upgrade' | 'dead' | 'ending';

const RANK: Partial<Record<MusicState, number>> = { calm: 0, searching: 1, alerted: 2 };
/** Time a lower tension must hold before the music follows it down, ms (by current state). */
export const HOLD_MS: Partial<Record<MusicState, number>> = { alerted: 4000, searching: 6000 };
/** How long a boss must have lost the player before the fight music gives way to listening. */
export const BOSS_HOLD_MS = 6000;
/** A search needs to hold this long, so a one-tick flicker does nothing, ms. An alarm does not wait. */
export const RISE_MS = 120;

/** How long the cross-fade into a layer takes, seconds: gradual cues build, sudden ones spike. */
export function fadeSeconds(from: MusicState, to: MusicState): number {
  if (to === 'alerted') return 0.05;
  if (to === 'searching' && from === 'calm') return 2.5;
  return 1.4;
}

export function musicTarget(
  mode: AudioMode,
  actors: readonly { alive: boolean; awareness: Awareness; isBoss: boolean; hp?: number; maxHp?: number }[],
): MusicState {
  if (mode === 'title') return 'calm';
  if (mode === 'ending') return 'ending';
  if (mode === 'dead') return 'silent';
  let target: MusicState = 'calm';
  for (const actor of actors) {
    if (!actor.alive) continue;
    // A boss who has been struck, or who has the player, is a fight; until then he is listening.
    if (actor.isBoss) {
      const hurt = (actor.hp ?? 0) < (actor.maxHp ?? 0);
      return hurt || actor.awareness === 'alerted' || actor.awareness === 'startled' ? 'boss' : 'bossCalm';
    }
    if (actor.awareness === 'alerted' || actor.awareness === 'startled') target = 'alerted';
    else if (actor.awareness === 'searching' && target === 'calm') target = 'searching';
  }
  return target;
}

export function createMusicDirector(initial: MusicState = 'silent') {
  let current = initial;
  let waiting: MusicState = initial;
  let waitedMs = 0;
  return {
    get state() {
      return current;
    },
    /** Returns the state to play after `dtMs` of wanting `target`. */
    update(target: MusicState, dtMs: number): MusicState {
      if (target === current) {
        waiting = current;
        waitedMs = 0;
        return current;
      }
      if (current === 'boss' && target === 'bossCalm') {
        waitedMs = waiting === target ? waitedMs + dtMs : dtMs;
        waiting = target;
        if (waitedMs >= BOSS_HOLD_MS) {
          current = target;
          waitedMs = 0;
        }
        return current;
      }
      const from = RANK[current];
      const to = RANK[target];
      // Boss, ending, silence and leaving them happen at once.
      if (from === undefined || to === undefined) {
        current = waiting = target;
        waitedMs = 0;
        return current;
      }
      const falling = to < from;
      // While falling, the wait carries over between lower targets (searching ↔ calm).
      const restart = falling ? (RANK[waiting] ?? from) >= from : waiting !== target;
      waitedMs = restart ? dtMs : waitedMs + dtMs;
      waiting = target;
      if (waitedMs >= (falling ? (HOLD_MS[current] ?? 0) : target === 'alerted' ? 0 : RISE_MS)) {
        current = target;
        waitedMs = 0;
      }
      return current;
    },
  };
}
