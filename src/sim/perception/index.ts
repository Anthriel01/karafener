/**
 * Owner: engineer A. Suspicion, awareness, hearing, "why did they see me".
 * Sight is evaluated at `updateHz` (staggered per enemy); the meter integrates every tick.
 */
import { sensesKey, setAwareness, type Senses } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { System } from '../contracts/system';
import { TICK_RATE } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { listen } from './hearing';
import { look } from './vision';

const FULL = 1 - 1e-6;
const FAINT = 0.02;

function evaluate(world: SimWorld, actor: ActorState, senses: Senses): void {
  const sight = look(world, actor);
  senses.sees = sight.rate > 0;
  senses.rate = sight.rate;
  senses.cap = sight.cap;
  if (!senses.sees) return;
  senses.cause = sight.cause;
  actor.lastKnown = { x: world.player.pos.x, z: world.player.pos.z };
  senses.interest = { x: actor.lastKnown.x, z: actor.lastKnown.z };
}

function integrate(world: SimWorld, actor: ActorState, senses: Senses, dtMs: number): void {
  const b = world.balance.perception;
  senses.stateMs += dtMs;
  if (senses.sees) {
    senses.msSinceSeen = 0;
    senses.msSinceStimulus = 0;
    if (actor.suspicion < senses.cap) actor.suspicion = Math.min(senses.cap, actor.suspicion + (senses.rate * dtMs) / 1000);
    return;
  }
  senses.msSinceSeen += dtMs;
  senses.msSinceStimulus += dtMs;
  if (senses.msSinceStimulus > b.decayDelayMs) {
    actor.suspicion = Math.max(0, actor.suspicion - (b.decayPerSec * dtMs) / 1000);
  }
}

function transition(world: SimWorld, actor: ActorState, senses: Senses): void {
  const b = world.balance.perception;
  switch (actor.awareness) {
    case 'startled':
      actor.suspicion = 1;
      if (senses.stateMs >= senses.startleMs) setAwareness(world, actor, 'alerted');
      return;
    case 'alerted':
      actor.suspicion = 1;
      if (senses.msSinceSeen >= b.lostToSearchingMs && senses.stateMs >= b.lostToSearchingMs) {
        actor.suspicion = 0.5;
        setAwareness(world, actor, 'searching');
      }
      return;
    default:
      break;
  }
  if (actor.suspicion >= FULL) {
    actor.suspicion = 1;
    senses.muted = false;
    // Only the first two alarms of an enemy leave a window to silence it.
    if (senses.startles >= 2) return setAwareness(world, actor, 'alerted');
    senses.startleMs = senses.startles === 0 ? b.startleMs : b.secondStartleMs;
    senses.startles++;
    return setAwareness(world, actor, 'startled');
  }
  if (actor.awareness === 'searching') {
    // Every glimpse restarts the search.
    if (senses.sees) senses.stateMs = 0;
    else if (senses.stateMs >= b.searchingMs) setAwareness(world, actor, 'uneasy');
    return;
  }
  if (actor.awareness === 'suspicious') {
    if (!senses.sees && !senses.investigating && actor.suspicion <= 0) {
      setAwareness(world, actor, senses.shaken || world.modifiers.startUneasy ? 'uneasy' : 'unaware');
    }
    return;
  }
  if (actor.suspicion >= b.suspiciousAt) return setAwareness(world, actor, 'suspicious');
  // On a "Uyanık Gece" the watch never settles again.
  if (actor.awareness === 'uneasy' && senses.stateMs >= b.uneasyMs && !world.modifiers.startUneasy) {
    senses.shaken = false;
    setAwareness(world, actor, 'unaware');
  }
}

function report(world: SimWorld): void {
  let top: ActorState | null = null;
  for (const actor of world.actors) {
    if (actor.alive && actor.suspicion > (top?.suspicion ?? FAINT)) top = actor;
  }
  world.detection = top
    ? { actorId: top.id, value: top.suspicion, cause: top.state.get(sensesKey).cause }
    : null;
}

export function createPerceptionSystem(): System {
  return {
    id: 'perception',
    init: listen,
    update(world, _cmd, dtMs) {
      const period = Math.max(1, Math.round(TICK_RATE / world.balance.perception.updateHz));
      world.actors.forEach((actor, index) => {
        const senses = actor.state.get(sensesKey);
        if (!actor.alive || actor.dissolved) {
          actor.suspicion = 0;
          senses.sees = false;
          return;
        }
        if ((world.tick + index) % period === 0) evaluate(world, actor, senses);
        integrate(world, actor, senses, dtMs);
        transition(world, actor, senses);
      });
      report(world);
    },
  };
}
