/** What the four abilities share: their memory and the rule for taking the body. */
import { defineStateKey } from '../../core/stateBag';
import type { ActionState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';

export interface Channel {
  /** The action on the player while the channel runs. */
  action: ActionState | null;
  /** Cancelled or interrupted: the key has to come up before it can start again. */
  blocked: boolean;
}

const channel = (): Channel => ({ action: null, blocked: false });

export const abilitiesKey = defineStateKey('abilities', () => ({
  dash: { action: null as ActionState | null, velocity: { x: 0, z: 0 }, bufferMs: 0 },
  draw: channel(),
  mend: channel(),
  absorb: channel(),
}));

export const openAction = (id: string, lengthMs: number): ActionState => ({
  id,
  phase: 'loop',
  elapsedMs: 0,
  durations: { windup: lengthMs, active: 0, recover: 0 },
});

/** A channel may start on an idle body, or over the absorb preview. */
export const handsFree = (world: SimWorld): boolean => {
  const { action } = world.player;
  return action === null || action.id === 'absorb';
};

export function release(world: SimWorld, held: Channel): void {
  if (held.action && world.player.action === held.action) world.player.action = null;
  held.action = null;
}
