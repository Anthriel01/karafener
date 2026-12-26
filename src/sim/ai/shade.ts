/** Shades are puppets of the light: without it they come apart, and nothing can touch them. */
import { clone } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { EntityId, Vec2 } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

declare module '../contracts/events' {
  interface SimEventMap {
    'shade:dissolved': { actorId: EntityId; pos: Vec2 };
    'shade:reformed': { actorId: EntityId; pos: Vec2 };
  }
}

const shadeKey = defineStateKey('ai:shade', () => ({ litMs: 0 }));

export function updateShades(world: SimWorld, dtMs: number): void {
  for (const actor of world.actors) {
    const { shadow } = actor.def;
    if (!shadow || !actor.alive) continue;
    const state = actor.state.get(shadeKey);
    if (actor.band === 0) {
      state.litMs = 0;
      if (actor.dissolved) continue;
      actor.dissolved = true;
      actor.action = null;
      actor.suspicion = 0;
      world.emit('shade:dissolved', { actorId: actor.id, pos: clone(actor.pos) });
    } else if (actor.dissolved) {
      state.litMs += dtMs;
      if (state.litMs < shadow.reformMs - 1e-6) continue;
      actor.dissolved = false;
      world.emit('shade:reformed', { actorId: actor.id, pos: clone(actor.pos) });
    }
  }
}
