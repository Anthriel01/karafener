/**
 * Shades are puppets of the light: without it they come apart. A shade apart sees, hears and shouts
 * nothing, cannot be touched, and remembers nothing when the light puts it back. Runs right after the
 * light, so no eye or ear of a shade outlives the light of its own tick.
 */
import { clone } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import { sensesKey, setAwareness } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { System } from '../contracts/system';
import type { EntityId, Vec2 } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

declare module '../contracts/events' {
  interface SimEventMap {
    'shade:dissolved': { actorId: EntityId; pos: Vec2 };
    'shade:reformed': { actorId: EntityId; pos: Vec2 };
  }
}

const shadeKey = defineStateKey('ai:shade', () => ({ litMs: 0 }));

/** Back to Habersiz (or Tedirgin on a "Uyanık Gece"), with no trace of the player left. */
function forget(world: SimWorld, actor: ActorState): void {
  const senses = actor.state.get(sensesKey);
  const uneasy = world.modifiers.startUneasy;
  setAwareness(world, actor, uneasy ? 'uneasy' : 'unaware');
  Object.assign(senses, sensesKey.create(), { shaken: uneasy });
  actor.suspicion = 0;
  actor.lastKnown = null;
}

function follow(world: SimWorld, actor: ActorState, reformMs: number, dtMs: number): void {
  const state = actor.state.get(shadeKey);
  if (actor.band === 0) {
    state.litMs = 0;
    if (actor.dissolved) return;
    actor.dissolved = true;
    actor.action = null;
    forget(world, actor);
    world.emit('shade:dissolved', { actorId: actor.id, pos: clone(actor.pos) });
  } else if (actor.dissolved) {
    state.litMs += dtMs;
    if (state.litMs < reformMs - 1e-6) return;
    actor.dissolved = false;
    world.emit('shade:reformed', { actorId: actor.id, pos: clone(actor.pos) });
  }
}

export function createShadeSystem(): System {
  return {
    id: 'shades',
    update(world, _cmd, dtMs) {
      for (const actor of world.actors) {
        const { shadow } = actor.def;
        if (!shadow) continue;
        if (actor.alive) follow(world, actor, shadow.reformMs, dtMs);
        else {
          // A puppet leaves no body to find.
          actor.dissolved = true;
          actor.bodyHidden = true;
        }
      }
    },
  };
}
