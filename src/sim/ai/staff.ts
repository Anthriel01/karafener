/**
 * The watchman's staff. A calm guard on patrol keeps time with it; the beat stops the moment anything is
 * wrong. A beat that stays silent after a takedown is missed by the nearest colleague in earshot.
 */
import { clone, distance } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import { sensesKey, setAwareness, setInterest } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { EntityId, Vec2 } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { brainOf, squadKey } from './state';

declare module '../contracts/events' {
  interface SimEventMap {
    'staff:strike': { actorId: EntityId; pos: Vec2 };
    /** `actorId` noticed that `silentId` stopped beating and is coming to `pos`. */
    'staff:missed': { actorId: EntityId; silentId: EntityId; pos: Vec2 };
  }
}

/** Ms into the current beat. */
const clockKey = defineStateKey('ai:staff', () => ({ ms: -1 }));
/** Neutralised watchmen nobody has missed yet: ms since their last beat. */
const silentKey = defineStateKey('ai:silent', () => new Map<EntityId, number>());

const calm = (a: ActorState): boolean => a.awareness === 'unaware' || a.awareness === 'uneasy';

function beat(world: SimWorld, actor: ActorState, dtMs: number): void {
  const { steps, stepM } = world.balance.perception.staff;
  const period = ((steps * stepM) / actor.def.speeds.patrol) * 1000;
  const clock = actor.state.get(clockKey);
  // Neighbours start on different beats.
  if (clock.ms < 0) clock.ms = ((actor.id * 0.37) % 1) * period;
  if (!calm(actor) || brainOf(actor).behaviour !== 'patrol') {
    clock.ms = 0;
    return;
  }
  clock.ms += dtMs;
  if (clock.ms < period) return;
  clock.ms -= period;
  world.emit('staff:strike', { actorId: actor.id, pos: clone(actor.pos) });
}

function miss(world: SimWorld, silentId: EntityId): boolean {
  const silent = world.actor(silentId);
  if (!silent || world.state.get(squadKey).foundBodies.has(silentId)) return true;
  const { earshotM } = world.balance.perception.staff;
  let friend: ActorState | undefined;
  let best = earshotM;
  for (const actor of world.actors) {
    if (!actor.alive || !actor.def.staff || !calm(actor)) continue;
    const d = distance(actor.pos, silent.pos);
    if (d <= best) {
      friend = actor;
      best = d;
    }
  }
  if (!friend) return false;
  const senses = friend.state.get(sensesKey);
  friend.lastKnown = clone(silent.pos);
  setInterest(senses, silent.pos);
  friend.suspicion = Math.max(friend.suspicion, world.balance.perception.suspiciousAt * 1.5);
  senses.msSinceStimulus = 0;
  senses.cause = 'sound';
  setAwareness(world, friend, 'suspicious');
  world.emit('staff:missed', { actorId: friend.id, silentId, pos: clone(silent.pos) });
  return true;
}

export function watchStaves(world: SimWorld): void {
  world.events.on('death', ({ actorId }) => {
    if (world.actor(actorId)?.def.staff) world.state.get(silentKey).set(actorId, 0);
  });
}

export function updateStaves(world: SimWorld, dtMs: number): void {
  for (const actor of world.actors) if (actor.alive && actor.def.staff) beat(world, actor, dtMs);
  const silent = world.state.get(silentKey);
  for (const [id, ms] of silent) {
    silent.set(id, ms + dtMs);
    if (ms + dtMs >= world.balance.perception.staff.missedMs && miss(world, id)) silent.delete(id);
  }
}
