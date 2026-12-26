/** Timed actions owned by combat: attacks, reactions and the takedown victim. */
import type { ActionPhase } from '../contracts/view';
import type { ActionState } from '../contracts/state';

/** Absorbs float drift so a 100 ms phase is exactly six 60 Hz ticks. */
const EPS = 1e-6;

export interface Durations {
  windup: number;
  active: number;
  recover: number;
}

export const createAction = (id: string, durations: Durations, phase: ActionPhase = 'windup'): ActionState => ({
  id,
  phase,
  elapsedMs: 0,
  durations: { ...durations },
});

export const totalMs = ({ windup, active, recover }: Durations): number => windup + active + recover;

function phaseAt(elapsedMs: number, d: Durations): ActionPhase {
  if (elapsedMs < d.windup - EPS) return 'windup';
  return elapsedMs < d.windup + d.active - EPS ? 'active' : 'recover';
}

/** Moves the action forward; true once it has run out. */
export function advance(action: ActionState, dtMs: number): boolean {
  action.elapsedMs += dtMs;
  if (action.elapsedMs >= totalMs(action.durations) - EPS) return true;
  action.phase = phaseAt(action.elapsedMs, action.durations);
  return false;
}
