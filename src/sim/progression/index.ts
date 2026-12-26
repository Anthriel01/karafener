/** Owner: engineer B. XP claims, level up cards, checkpoints, exits, death shadows. */
import { PLAYER_ID } from '../contracts/types';
import type { System } from '../contracts/system';
import type { SimWorld } from '../contracts/world';
import { claim } from './awards';
import { clearEchoes, forgetEcho, leaveEcho, trackSafeDark } from './echo';
import { visitPlaces } from './places';
import { watchBossMark } from './bossMark';
import { recordOf } from './record';
import { watchSeals } from './seals';

export { createProgressionService, createProfile } from './service';
export { xpToNext } from './xp';
export { offeredSeals, roomSeals, sealsOf, SEAL_IDS, type RoomSeals, type SealId } from './seals';

function listen(world: SimWorld): void {
  // Booked at once, so that only looking at it later changes nothing.
  recordOf(world);
  watchSeals(world);
  watchBossMark(world);
  const level = world.level.id;
  world.events.on('death', ({ actorId }) => {
    const actor = world.actor(actorId);
    if (!actor) return;
    claim(world, `enemy:${level}:${actor.spawnId}`, actor.def.xp);
    if (actor.isBoss) clearEchoes(world);
  });
  world.events.on('lamp:absorbed', ({ lampId, byId }) => {
    if (byId === PLAYER_ID) claim(world, `lamp:${level}:${lampId}`, world.balance.progression.rewards.lamp);
  });
  world.events.on('echo:claimed', ({ echoId }) => forgetEcho(world, echoId));
  world.events.on('player:died', () => leaveEcho(world));
}

export function createProgressionSystem(): System {
  return {
    id: 'progression',
    init: listen,
    update(world, cmd) {
      trackSafeDark(world);
      visitPlaces(world, cmd);
    },
  };
}
