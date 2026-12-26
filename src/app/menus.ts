/**
 * The pages beside the story: the looks, the hideout's ledger and "Aynı Gece". Each action changes
 * the save and asks for its page to be drawn again.
 */
import { lookColors, type CosmeticSlot } from '../content/cosmetics';
import { stations } from '../content/levels/siginak';
import type { ShiftId } from '../content/modifiers';
import type { ContentIndex } from '../sim/contracts/content';
import type { Vec2 } from '../sim/contracts/types';
import { createProfile } from '../sim/progression';
import type { LedgerTab, ScreenModel } from '../ui';
import { openChest, wear } from './collection';
import { dailyPick, dateKey, todays, type DailyPick } from './daily';
import { resultLine } from './dailyRun';
import { ledgerModel, roomName } from './models';
import { HIDEOUT, rooms } from './route';
import type { Session } from './session';

const ALL_TABS: readonly LedgerTab[] = ['names', 'looks', 'seals', 'shifts'];
/** The room's furniture and the page each one is. */
const STATIONS: readonly (readonly [Vec2, LedgerTab])[] = [
  [stations.names, 'names'],
  [stations.wardrobe, 'looks'],
  [stations.terms, 'shifts'],
];
const STATION_M = 2.4;

/** The page of the nearest station, if the hero stands at one. */
export function pageAt(pos: Readonly<Vec2>): LedgerTab | null {
  const near = STATIONS.map(([at, tab]) => ({ tab, d: Math.hypot(at.x - pos.x, at.z - pos.z) }))
    .filter((s) => s.d <= STATION_M)
    .sort((a, b) => a.d - b.d);
  return near[0]?.tab ?? null;
}

export interface MenuDeps {
  content: ContentIndex;
  session: Session;
  startLevelId: string;
  today?(): Date;
  /** 0..1, for the chest. */
  roll?(): number;
}

export function createMenus({ content, session, startLevelId, today = () => new Date(), roll = Math.random }: MenuDeps) {
  let tabs: readonly LedgerTab[] = ALL_TABS;
  let drawn: string | null = null;
  let first: LedgerTab | null = null;

  /** Rooms a daily can fall on: built, with watchmen, without a boss. */
  const dailyRooms = () =>
    rooms(session.has).filter((id) => {
      const { spawns } = content.levels.get(id);
      return id !== HIDEOUT && spawns.length > 0 && !spawns.some((s) => content.bosses.has(s.def));
    });

  const daily = () => {
    const date = dateKey(today());
    const state = (session.save.daily = todays(session.save.daily, date));
    return { state, pick: dailyPick(date, dailyRooms()) };
  };

  return {
    looks: () => lookColors(session.save.collection.equipped),

    /** `at`: where the hero stands in the hideout; `null` opens the looks alone. */
    open(at: Readonly<Vec2> | null): void {
      tabs = at ? ALL_TABS : ['looks'];
      first = at ? pageAt(at) : null;
      drawn = null;
    },
    ledger(): ScreenModel {
      const profile = session.save.run?.profile ?? createProfile();
      const shifts = session.save.run?.shifts ?? [];
      const source = { content, start: startLevelId, profile, collection: session.save.collection, shifts, drawn };
      const tab = first;
      first = null;
      return { screen: 'hideout', ...ledgerModel(source, tabs), ...(tab ? { tab } : {}) };
    },
    wear(slot: CosmeticSlot, id: string | null): void {
      wear(session.save.collection, slot, id);
      session.write();
    },
    openChest(): boolean {
      drawn = openChest(session.save.collection, roll());
      session.write();
      return drawn !== null;
    },
    shift(id: ShiftId, on: boolean): void {
      const run = session.save.run;
      if (!run) return;
      run.shifts = run.shifts.filter((s) => s !== id);
      if (on) run.shifts.push(id);
      session.write();
    },

    dailyModel(): ScreenModel {
      const { state, pick } = daily();
      const room = pick ? roomName(content, pick.levelId) : '';
      return { screen: 'daily', room, shifts: pick?.shifts ?? [], line: state.line };
    },
    /** Today's room, unless it has been finished. */
    startDaily(): DailyPick | null {
      const { state, pick } = daily();
      return state.line === null ? pick : null;
    },
    finishDaily(): void {
      const state = session.save.daily;
      if (!state || !session.daily) return;
      const room = roomName(content, session.daily.levelId);
      state.line = resultLine(state, room, session.daily.shifts, session.sim.roomSeals().holding);
      session.write();
    },
    dailyLine: () => session.save.daily?.line ?? null,
  };
}
