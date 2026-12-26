/**
 * "Gölge Mühürleri": three independent marks per room. They grant nothing; `sealsOf` is the read side
 * for whatever rewards them later (cosmetics, v0.1).
 *
 *   silent     no enemy reached `alerted` during the try
 *   bloodless  no enemy died during the try (a boss the exit requires does not count against it)
 *   hidden     the room's secret was found, in this try or an earlier one
 */
import { defineStateKey } from '../../core/stateBag';
import type { LevelDef } from '../contracts/level';
import type { PlayerProfile } from '../contracts/profile';
import type { RoomSeals, SealId } from '../contracts/seals';
import type { SimWorld } from '../contracts/world';
import { recordOf } from './record';

export { SEAL_IDS, type RoomSeals, type SealId } from '../contracts/seals';
import { SEAL_IDS } from '../contracts/seals';

declare module '../contracts/events' {
  interface SimEventMap {
    /** Emitted just before `room:exit`. `newly` were not on the profile yet. */
    'room:sealed': { levelId: string; offered: SealId[]; earned: SealId[]; newly: SealId[] };
  }
}

/** What happened in the current try. */
const tryKey = defineStateKey('seals', () => ({ alarmed: false, killed: false }));

/** Seals a room can hand out: a room with only a boss cannot be crossed unseen or without the kill. */
export function offeredSeals(level: LevelDef, isBoss: (defId: string) => boolean): SealId[] {
  const guarded = level.spawns.some((s) => !isBoss(s.def));
  const hidden = (level.secrets?.length ?? 0) > 0;
  return SEAL_IDS.filter((id) => (id === 'hidden' ? hidden : guarded));
}

/** Seals the profile holds for a room, in `SEAL_IDS` order. */
export const sealsOf = (profile: Readonly<PlayerProfile>, levelId: string): SealId[] =>
  SEAL_IDS.filter((id) => profile.seals[levelId]?.includes(id));

export function watchSeals(world: SimWorld): void {
  const state = world.state.get(tryKey);
  world.events.on('awareness:changed', (e) => {
    if (e.to === 'alerted') state.alarmed = true;
  });
  world.events.on('death', ({ actorId }) => {
    if (!world.actor(actorId)?.isBoss) state.killed = true;
  });
}

/** How the three stand right now: what leaving the room at this moment would stamp. */
export function roomSeals(world: SimWorld): RoomSeals {
  const { level, content } = world;
  const record = recordOf(world);
  const state = world.state.get(tryKey);
  const offered = offeredSeals(level, (id) => content.bosses.has(id));
  const found = (level.secrets ?? []).some((s) => record.secrets.has(`secret:${level.id}:${s.id}`));
  const holds: Record<SealId, boolean> = { silent: !state.alarmed, bloodless: !state.killed, hidden: found };
  return {
    levelId: level.id,
    offered,
    holding: offered.filter((id) => holds[id]),
    stored: [...(record.seals[level.id] ?? [])],
  };
}

/** Books the room's seals at its exit. */
export function stampSeals(world: SimWorld): void {
  const { levelId, offered, holding, stored } = roomSeals(world);
  const newly = holding.filter((id) => !stored.includes(id));
  if (newly.length) recordOf(world).seals[levelId] = SEAL_IDS.filter((id) => stored.includes(id) || newly.includes(id));
  if (offered.length) world.emit('room:sealed', { levelId, offered, earned: holding, newly });
}
