/** The third step of the alarm ladder: someone with a light comes in through a door, once a room. */
import { clone, distance, type Vec2 } from '../../core/math';
import { sensesKey, setAwareness, setInterest } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { squadKey } from './state';

declare module '../contracts/events' {
  interface SimEventMap {
    'guard:summoned': { actorId: EntityId; pos: Vec2 };
  }
}

/** How far from a lamp the summoned one walks past it, towards the middle of the room, m. */
const BESIDE_M = 1;

function towards(from: Readonly<Vec2>, to: Readonly<Vec2>, metres: number): Vec2 {
  const d = distance(from, to) || 1;
  return { x: from.x + ((to.x - from.x) / d) * metres, z: from.z + ((to.z - from.z) / d) * metres };
}

/** The door furthest from the player: nobody appears at their elbow. */
function door(world: SimWorld): Vec2 | null {
  const doors = world.level.exits.map((e) => ({ x: e.rect.x + e.rect.w / 2, z: e.rect.z + e.rect.d / 2 }));
  return doors.sort((a, b) => distance(b, world.player.pos) - distance(a, world.player.pos))[0] ?? null;
}

function send(world: SimWorld, actor: ActorState, to: Readonly<Vec2>): void {
  const senses = actor.state.get(sensesKey);
  setInterest(senses, to);
  actor.suspicion = Math.max(actor.suspicion, world.balance.perception.suspiciousAt * 1.5);
  senses.msSinceStimulus = 0;
  setAwareness(world, actor, 'suspicious');
}

/** `hasKeepers`: a room without watchmen to hear the call has nobody to send. */
export function summon(world: SimWorld, lampPos: Readonly<Vec2>, hasKeepers: boolean): void {
  const squad = world.state.get(squadKey);
  const defId = world.balance.alarmLadder.summon.def;
  if (squad.summoned || !hasKeepers || !world.content.enemies.has(defId)) return;
  // One already caught up in a chase or a search is not called off it; the next swallow asks again.
  const free = (a: ActorState) => a.awareness === 'unaware' || a.awareness === 'uneasy' || a.awareness === 'suspicious';
  const bearer = world.actors.find((a) => a.alive && a.defId === defId);
  if (bearer) {
    if (!free(bearer)) return;
    squad.summoned = true;
    send(world, bearer, lampPos);
    return;
  }
  const pos = door(world);
  if (!pos) return;
  squad.summoned = true;
  const centre = { x: world.level.size.w / 2, z: world.level.size.d / 2 };
  const actor = world.spawnActor({
    id: 'ihbar',
    def: defId,
    pos,
    facing: Math.atan2(centre.x - pos.x, centre.z - pos.z),
    // He makes the round of the room's lamps with his light.
    patrol: world.lamps.map((lamp) => ({ pos: towards(lamp.pos, centre, BESIDE_M), waitMs: 1200 })),
  });
  send(world, actor, lampPos);
  world.emit('guard:summoned', { actorId: actor.id, pos: clone(actor.pos) });
}
