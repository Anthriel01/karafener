/** Ears and pain: noises, footsteps, shouts and being struck. All event driven. */
import { distance, type Vec2 } from '../../core/math';
import { sensesKey, setAwareness, setInterest } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

/** A noise this close to the player came from the player's own body. */
const OWN_NOISE_M = 1.5;
/** How far towards an unseen attacker a struck enemy guesses, m. */
const GUESS_M = 4;

const fighting = (a: ActorState): boolean => a.awareness === 'alerted' || a.awareness === 'startled';

function hear(world: SimWorld, actor: ActorState, pos: Readonly<Vec2>, bump: number): void {
  const senses = actor.state.get(sensesKey);
  const own = distance(pos, world.player.pos) <= OWN_NOISE_M;
  if (own) actor.lastKnown = { x: pos.x, z: pos.z };
  setInterest(senses, pos);
  if (fighting(actor)) return;
  const cap = world.balance.perception.noiseCap;
  actor.suspicion = Math.max(actor.suspicion, Math.min(cap, actor.suspicion + bump));
  senses.msSinceStimulus = 0;
  senses.cause = 'sound';
  if (actor.awareness === 'searching') {
    actor.lastKnown = { x: pos.x, z: pos.z };
    senses.stateMs = 0;
  }
}

function listeners(world: SimWorld, pos: Readonly<Vec2>, radius: number, sourceId: EntityId, bump: number): void {
  for (const actor of world.actors) {
    if (!actor.alive || actor.dissolved || actor.id === sourceId) continue;
    const reach = world.lineOfSight(pos, actor.pos) ? radius : radius * world.balance.perception.wallMuffle;
    if (distance(pos, actor.pos) <= reach) hear(world, actor, pos, bump);
  }
}

function struck(world: SimWorld, targetId: EntityId, sourceId: EntityId): void {
  const actor = world.actor(targetId);
  if (!actor || sourceId !== PLAYER_ID) return;
  const senses = actor.state.get(sensesKey);
  if (actor.awareness === 'startled') {
    senses.muted = true;
    return;
  }
  const from = world.player.pos;
  const d = distance(actor.pos, from);
  const t = d > GUESS_M ? GUESS_M / d : 1;
  const guess = { x: actor.pos.x + (from.x - actor.pos.x) * t, z: actor.pos.z + (from.z - actor.pos.z) * t };
  actor.lastKnown = guess;
  setInterest(senses, guess);
  senses.cause = 'contact';
  senses.msSinceStimulus = 0;
  senses.msSinceSeen = 0;
  if (!fighting(actor)) actor.suspicion = 1;
}

export function listen(world: SimWorld): void {
  const b = world.balance.perception;
  // `sound` is what `sim/sound` lets through: masking and conduits are already applied.
  world.events.on('sound', (e) => {
    if (e.kind === 'footstep') return listeners(world, e.pos, e.radius, e.sourceId, b.footstepBump);
    // Shouts travel as `alarm:shout`; enemies ignore each other's other noises unless it is the
    // sound of a fight.
    if (e.kind === 'shout') return;
    if (e.kind !== 'combat' && world.actor(e.sourceId)) return;
    listeners(world, e.pos, e.radius, e.sourceId, b.noiseBump);
  });
  world.events.on('alarm:shout', (e) => {
    const shouter = world.actor(e.actorId);
    const trace = shouter?.lastKnown ?? e.pos;
    for (const actor of world.actors) {
      if (!actor.alive || actor.dissolved || actor.id === e.actorId || fighting(actor) || distance(e.pos, actor.pos) > e.radius) continue;
      const senses = actor.state.get(sensesKey);
      actor.lastKnown = { x: trace.x, z: trace.z };
      setInterest(senses, trace);
      actor.suspicion = Math.max(actor.suspicion, 0.4);
      senses.msSinceStimulus = 0;
      setAwareness(world, actor, 'searching');
      senses.stateMs = 0;
    }
  });
  world.events.on('hit', (e) => struck(world, e.targetId, e.sourceId));
  world.events.on('blocked', (e) => struck(world, e.targetId, e.sourceId));
}
