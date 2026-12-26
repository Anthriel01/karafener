/** What the events of a tick add to the run and to the collection. Screens are the game's business. */
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import { PLAYER_ID } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import { offeredSeals } from '../sim/progression';
import { awardChest, earn } from './collection';
import type { Session } from './session';
import { DAY_YARD, isShift } from './variants';

/** Returns how many new looks were earned. */
export function tally(events: readonly SimEvent[], view: WorldView, session: Session, usedKeys: Set<string>): number {
  const stats = session.daily ? undefined : session.save.run?.stats;
  const { collection } = session.save;
  const beaten = session.daily ? undefined : session.save.run?.beaten;
  let earned = 0;
  for (const event of events) {
    switch (event.type) {
      case 'lamp:absorbed':
        if (stats && event.byId === PLAYER_ID) stats.lampsSnuffed++;
        // The last lamp put out in the yard decides how the night shift stands.
        if (event.byId === PLAYER_ID && session.levelId === DAY_YARD && isShift(event.lampId)) session.lastLamp = event.lampId;
        break;
      case 'ability:absorbed':
        usedKeys.add('Q');
        break;
      case 'dash':
        if (event.actorId === PLAYER_ID) usedKeys.add('Space');
        break;
      case 'takedown':
        if (stats && event.sourceId === PLAYER_ID) stats.takedowns++;
        break;
      case 'awareness:changed':
        if (stats && event.to === 'alerted' && event.from !== 'alerted') stats.alarms++;
        break;
      case 'secret:found':
        if (!collection.names.includes(event.secretId)) collection.names.push(event.secretId);
        earned += earn(collection, { names: collection.names.length }).length;
        break;
      case 'death':
        if (beaten && view.actors.some((a) => a.id === event.actorId && a.isBoss)) {
          if (!beaten.includes(event.defId)) beaten.push(event.defId);
          earned += earn(collection, { boss: event.defId }).length;
        }
        break;
      case 'room:sealed':
        if (session.daily) break;
        if (event.newly.length > 0) awardChest(collection, event.levelId);
        earned += earn(collection, { fullSeals: event.earned.length === 3 }).length;
        break;
    }
  }
  if (view.player.sneaking) usedKeys.add('Shift');
  if (view.player.band === 2) session.lit = true;
  return earned;
}

/** Marks a finished room: under which conditions, and whether it was crossed wholly unlit. */
export function roomDone(session: Session, content: ContentIndex): number {
  const { collection, run } = session.save;
  // Only a finished visit to the yard decides where tonight's lamp hangs.
  if (run && !session.daily && session.lastLamp) run.yardLamp = session.lastLamp;
  const level = content.levels.get(session.levelId);
  const guarded = offeredSeals(level, (id) => content.bosses.has(id)).includes('silent');
  const bossRoom = level.spawns.some((s) => content.bosses.has(s.def));
  let earned = 0;
  if (guarded && !session.lit) earned += earn(collection, { unlit: true }).length;
  if (session.shifts.length > 0 && (guarded || bossRoom)) {
    const held = collection.shiftMarks[level.id] ?? [];
    collection.shiftMarks[level.id] = [...new Set([...held, ...session.shifts])];
    earned += earn(collection, { shift: true }).length;
  }
  return earned;
}
