/** The alarm ladder and lamp jobs: who goes to a snuffed lamp (DESIGN §1.4). */
import { distance } from '../../core/math';
import type { AlertService } from '../contracts/services';
import type { ActorState, LampState } from '../contracts/state';
import { PLAYER_ID, TICK_RATE, type EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { setAwareness } from '../contracts/senses';
import { squadKey, type LampJob } from './state';
import { summon } from './summon';

/** Only enemies that know how to tend lamps answer. */
const tends = (actor: ActorState): boolean => actor.def.behaviours.some((b) => b.id === 'relight');
const calm = (a: ActorState): boolean =>
  a.awareness === 'unaware' || a.awareness === 'suspicious' || a.awareness === 'uneasy';

/** Snuffs still counting on the ladder. */
function recentSnuffs(world: SimWorld): number[] {
  const span = (world.balance.alarmLadder.windowMs * TICK_RATE) / 1000;
  return world.state.get(squadKey).snuffs.filter((t) => world.tick - t < span);
}

function pickResponders(world: SimWorld, lamp: LampState, count: number): EntityId[] {
  const jobs = world.state.get(squadKey).jobs;
  const cost = (a: ActorState) => distance(a.pos, lamp.pos) * (world.lineOfSight(a.pos, lamp.pos) ? 1 : 1.5);
  const rank = (a: ActorState, b: ActorState) =>
    Number(b.id === lamp.keeperId) - Number(a.id === lamp.keeperId) || cost(a) - cost(b) || a.id - b.id;
  const able = world.actors.filter((a) => a.alive && !a.isBoss && tends(a));
  const free = able.filter((a) => calm(a) && !jobs.get(a.id)?.some((j) => j.lampId !== lamp.id));
  if (free.length) return free.sort(rank).slice(0, count).map((a) => a.id);
  // Everyone is busy: the keeper remembers it and comes when done.
  const keeper = able.find((a) => a.id === lamp.keeperId);
  return keeper ? [keeper.id] : [];
}

export function createAlertService(): AlertService {
  return {
    lampResponders(world, lampId) {
      const step = recentSnuffs(world).length + 1;
      const lamp = world.lamp(lampId);
      if (!lamp) return { actorIds: [], step };
      const counts = world.balance.alarmLadder.respondersByStep;
      const count = counts[Math.min(step, counts.length) - 1] ?? 1;
      return { actorIds: pickResponders(world, lamp, count), step };
    },
  };
}

export function removeLampJobs(world: SimWorld, lampId: string): void {
  const jobs = world.state.get(squadKey).jobs;
  for (const [id, list] of jobs) {
    const rest = list.filter((j) => j.lampId !== lampId);
    if (rest.length) jobs.set(id, rest);
    else jobs.delete(id);
  }
}

export const currentJob = (world: SimWorld, actorId: EntityId): LampJob | undefined =>
  world.state.get(squadKey).jobs.get(actorId)?.[0];

export function finishJob(world: SimWorld, actorId: EntityId): void {
  const jobs = world.state.get(squadKey).jobs;
  const list = jobs.get(actorId);
  list?.shift();
  if (!list?.length) jobs.delete(actorId);
}

export function watchLamps(world: SimWorld): void {
  const squad = world.state.get(squadKey);
  world.events.on('lamp:absorbed', (e) => {
    if (e.byId !== PLAYER_ID) return;
    const { actorIds } = world.services.alert.lampResponders(world, e.lampId);
    squad.snuffs = [...recentSnuffs(world), world.tick];
    if (squad.snuffs.length >= world.balance.alarmLadder.summon.atStep) {
      summon(world, e.pos, world.actors.some((a) => a.alive && !a.isBoss && tends(a)));
    }
    removeLampJobs(world, e.lampId);
    const lamp = world.lamp(e.lampId);
    actorIds.forEach((id, index) => {
      const actor = world.actor(id);
      if (!actor || !lamp) return;
      const list = squad.jobs.get(id) ?? [];
      list.push({ lampId: e.lampId, kind: index === 0 && lamp.wicks > 0 ? 'relight' : 'watch' });
      squad.jobs.set(id, list);
      if (actor.awareness === 'unaware') setAwareness(world, actor, 'uneasy');
      world.emit('lamp:noticed', { lampId: e.lampId, actorId: id, pos: { x: e.pos.x, z: e.pos.z } });
    });
  });
  world.events.on('lamp:relit', (e) => removeLampJobs(world, e.lampId));
  // Whoever is already on the way to a swallowed lamp still comes to look, rope or no rope.
  world.events.on('lamp:cut', (e) => e.wasLit && removeLampJobs(world, e.lampId));
}
