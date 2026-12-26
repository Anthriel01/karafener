import type { Vec2 } from './types';

/**
 * Everything the player can ask for during one tick. Produced by `input/` or by bots.
 * "Edge" fields are true only on the tick the key went down; "held" fields stay true while held.
 */
export interface PlayerCommand {
  /** Held. Desired movement in world axes, length ≤ 1. */
  move: Vec2;
  /** World point on the ground under the cursor; the player faces it. */
  aim: Vec2;
  /** Held or toggled: quiet walk. */
  sneak: boolean;
  /** Edge: dagger. */
  attack: boolean;
  /** Held: draw the ember arrow; the tick it turns false releases the arrow. */
  shoot: boolean;
  /** Held: preview lamp absorption; the tick it turns false absorbs. */
  absorb: boolean;
  /** Edge: abort the current draw or absorb preview. */
  cancel: boolean;
  /** Edge: shadow step. */
  dash: boolean;
  /** Held: cauterise (mend); releasing early aborts. */
  mend: boolean;
  /** Edge: interact with the world (doors, secrets). */
  interact: boolean;
}

export const emptyCommand = (): PlayerCommand => ({
  move: { x: 0, z: 0 },
  aim: { x: 0, z: 0 },
  sneak: false,
  attack: false,
  shoot: false,
  absorb: false,
  cancel: false,
  dash: false,
  mend: false,
  interact: false,
});
