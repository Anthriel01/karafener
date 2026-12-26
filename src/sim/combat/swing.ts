/** Starting and driving one attack timeline, shared by the player and every actor. */
import { dirFromFacing } from '../../core/angle';
import { scale } from '../../core/math';
import type { AttackDef } from '../contracts/content';
import type { ActorState, PlayerState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { combatKey, type Swing } from './state';
import { createAction } from './timeline';

export function startSwing(world: SimWorld, body: PlayerState | ActorState, def: AttackDef, facing: number): Swing {
  const state = body.state.get(combatKey);
  const action = createAction(def.id, { windup: def.windupMs, active: def.activeMs, recover: def.recoverMs });
  const swing: Swing = {
    def,
    action,
    facing,
    hit: new Set(),
    damage: def.damage,
    released: false,
    comboIndex: -1,
  };
  state.swing = swing;
  state.reaction = null;
  body.action = action;
  world.emit('attack:started', { actorId: body.id, attackId: def.id });
  return swing;
}

/** Roots the body, locks its facing and carries the lunge through windup and strike. */
export function restrain(body: PlayerState | ActorState, swing: Swing): void {
  const { def, action } = swing;
  body.motion.speedScale = 0;
  if (def.handledBy) return;
  body.motion.faceOverride = swing.facing;
  if (def.lunge && action.phase !== 'recover') {
    const seconds = (def.windupMs + def.activeMs) / 1000;
    body.motion.override = scale(dirFromFacing(swing.facing), def.lunge / seconds);
  }
}
