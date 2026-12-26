/** Flinch, stagger and block: short poses that take the body away from whatever it was doing. */
import type { ActorState, PlayerState } from '../contracts/state';
import { combatKey } from './state';
import { createAction } from './timeline';

export function react(body: PlayerState | ActorState, id: 'hurt' | 'stagger' | 'block', ms: number): void {
  const state = body.state.get(combatKey);
  // A short flinch never cuts a longer stagger.
  const current = state.reaction;
  if (current && body.action === current && current.durations.recover - current.elapsedMs > ms) return;
  state.swing = null;
  state.reaction = createAction(id, { windup: 0, active: 0, recover: ms }, 'recover');
  body.action = state.reaction;
}
