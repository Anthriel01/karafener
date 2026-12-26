/**
 * Near escapes: an enemy's suspicion climbed past the line and fell again without an alarm. Only the
 * moment is detected here; sound and picture decide what to make of it.
 */
import { defineStateKey } from '../../core/stateBag';
import type { System } from '../contracts/system';
import { TICK_RATE, type EntityId } from '../contracts/types';

declare module '../contracts/events' {
  interface SimEventMap {
    /** `peak` is the highest suspicion reached, 0..1. */
    'suspicion:near-miss': { actorId: EntityId; peak: number };
  }
}

/** Suspicion that makes it close, and the fall that ends it. */
export const NEAR_AT = 0.85;
export const FALLEN_BELOW = 0.75;
/** One enemy does not announce the same near miss again for this long. */
const AGAIN_MS = 6000;

const key = defineStateKey('tension', () => ({ peak: 0, quietUntil: 0 }));

export function createTensionSystem(): System {
  return {
    id: 'tension',
    update(world) {
      for (const actor of world.actors) {
        const state = actor.state.get(key);
        // Alarmed, or gone: this was no escape.
        if (!actor.alive || !world.player.alive || actor.awareness === 'alerted' || actor.awareness === 'startled') {
          state.peak = 0;
          continue;
        }
        if (actor.suspicion >= NEAR_AT) {
          state.peak = Math.max(state.peak, actor.suspicion);
        } else if (state.peak > 0 && actor.suspicion < FALLEN_BELOW) {
          if (world.tick >= state.quietUntil) {
            state.quietUntil = world.tick + Math.round((AGAIN_MS * TICK_RATE) / 1000);
            world.emit('suspicion:near-miss', { actorId: actor.id, peak: state.peak });
          }
          state.peak = 0;
        }
      }
    },
  };
}
