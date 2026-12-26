/** What each screen shows, built from the run, the collection and the content. No state of its own. */
import { COSMETICS, type Cosmetic } from '../content/cosmetics';
import { SHIFT_IDS, type ShiftId } from '../content/modifiers';
import { t, tMaybe, type StringKey } from '../content/strings';
import type { ContentIndex } from '../sim/contracts/content';
import type { PlayerProfile } from '../sim/contracts/profile';
import { offeredSeals, sealsOf } from '../sim/progression';
import type { LedgerModel, LedgerTab, LookModel, RoomSealsModel, UpgradeCard } from '../ui';
import { chestPool, type Collection } from './collection';
import { rooms } from './route';

export const roomName = (content: ContentIndex, id: string): string =>
  tMaybe(`level.${id}.name`) ?? (content.levels.has(id) ? content.levels.get(id).name : id);

export const bossName = (content: ContentIndex, id: string): string =>
  tMaybe(`actor.${id}`) ?? (content.bosses.has(id) ? content.bosses.get(id).name : id);

export const cardModels = (content: ContentIndex, ids: readonly string[]): UpgradeCard[] =>
  ids
    .filter((id) => content.upgrades.has(id))
    .map((id) => ({
      id,
      name: tMaybe(`card.${id}.name`) ?? content.upgrades.get(id).name,
      text: tMaybe(`card.${id}.text`) ?? content.upgrades.get(id).text,
    }));

const storyRooms = (content: ContentIndex, start: string): string[] => {
  const built = rooms((id) => content.levels.has(id));
  return built.includes(start) || !content.levels.has(start) ? built : [start, ...built];
};

/** The rooms in play order, each with the seals it can hand out and those earned. */
export function sealLedger(
  content: ContentIndex,
  start: string,
  profile: PlayerProfile,
  marks: Collection['shiftMarks'],
): RoomSealsModel[] {
  return storyRooms(content, start).map((id) => ({
    name: roomName(content, id),
    offered: offeredSeals(content.levels.get(id), (def) => content.bosses.has(def)),
    earned: sealsOf(profile, id),
    marks: marks[id] ?? [],
  }));
}

/** The wall of names: one place per secret in the story; the unfound stay blank. */
export function nameWall(content: ContentIndex, start: string, found: readonly string[]): (string | null)[] {
  return storyRooms(content, start)
    .flatMap((id) => content.levels.get(id).secrets ?? [])
    .map((secret) => (found.includes(secret.id) ? (tMaybe(`name.${secret.id}`) ?? secret.id) : null));
}

function deedText(look: Cosmetic): string {
  const deed = look.deed;
  if (deed.kind === 'names') return t('deed.names', { n: deed.count });
  return t((deed.kind === 'boss' ? `deed.boss.${deed.boss}` : `deed.${deed.kind}`) as StringKey);
}

export const lookModels = (collection: Collection): LookModel[] =>
  COSMETICS.map((look) => ({
    id: look.id,
    slot: look.slot,
    color: look.color,
    owned: collection.owned.includes(look.id),
    worn: collection.equipped[look.slot] === look.id,
    // A boss not yet met is not named: the look only stays locked.
    deed: look.deed.kind === 'boss' && !collection.met.includes(look.deed.boss) ? '' : deedText(look),
  }));

export interface LedgerSource {
  content: ContentIndex;
  start: string;
  profile: PlayerProfile;
  collection: Collection;
  shifts: readonly ShiftId[];
  drawn: string | null;
}

export function ledgerModel(source: LedgerSource, tabs: readonly LedgerTab[]): LedgerModel {
  const { content, start, profile, collection, shifts, drawn } = source;
  return {
    tabs,
    names: nameWall(content, start, collection.names),
    looks: lookModels(collection),
    chests: collection.chests,
    pool: chestPool(collection).length,
    drawn,
    rooms: sealLedger(content, start, profile, collection.shiftMarks),
    shifts: SHIFT_IDS.map((id) => ({ id, on: shifts.includes(id) })),
  };
}
