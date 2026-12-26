/** A light that walks: the pool follows its bearer until it is swallowed or they fall. */
import { clone } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import { setAwareness } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { EntityId, Vec2 } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

declare module '../contracts/events' {
  interface SimEventMap {
    /** The bearer's light was swallowed. */
    'handlamp:out': { actorId: EntityId; pos: Vec2 };
    'handlamp:lit': { actorId: EntityId; pos: Vec2 };
  }
}

/** Never runs out on its own; refreshed every tick all the same. */
const FOREVER_MS = 1e9;

export const handlampKey = defineStateKey('ai:handlamp', () => ({ lit: true, poolId: null as EntityId | null }));

export function lightHandlamp(world: SimWorld, actor: ActorState): void {
  const def = actor.def.handlamp;
  if (!def) return;
  const state = actor.state.get(handlampKey);
  state.lit = true;
  state.poolId = world.addLightPool({
    pos: actor.pos, radius: def.radius, intensity: 1, ttlMs: FOREVER_MS, source: 'handlamp',
  }).id;
}

export function carryHandlamps(world: SimWorld): void {
  for (const actor of world.actors) {
    const def = actor.def.handlamp;
    if (!def) continue;
    const state = actor.state.get(handlampKey);
    const index = world.lightPools.findIndex((p) => p.id === state.poolId);
    const pool = world.lightPools[index];
    if (!actor.alive) {
      if (pool) world.lightPools.splice(index, 1);
      state.poolId = null;
      state.lit = false;
    } else if (!state.lit) {
      continue;
    } else if (state.poolId === null) {
      lightHandlamp(world, actor);
    } else if (!pool) {
      state.lit = false;
      state.poolId = null;
      if (actor.awareness === 'unaware') setAwareness(world, actor, 'uneasy');
      world.emit('handlamp:out', { actorId: actor.id, pos: clone(actor.pos) });
      world.emit('request:stagger', { targetId: actor.id, ms: def.flinchMs });
    } else {
      pool.pos = clone(actor.pos);
      pool.ttlMs = FOREVER_MS;
    }
  }
}
