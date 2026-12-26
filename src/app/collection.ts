/**
 * What the player keeps across games: looks and lantern chests, the names found, the marks of rooms
 * finished under a condition. Looks grant nothing but looks.
 */
import { COSMETIC_SLOTS, COSMETICS, cosmeticById, type Cosmetic, type LookSet } from '../content/cosmetics';
import { SHIFT_IDS, type ShiftId } from '../content/modifiers';

export interface Collection {
  owned: string[];
  equipped: LookSet;
  /** Chests waiting to be opened. */
  chests: number;
  /** Rooms that have given their chest. */
  chestRooms: string[];
  /** Bosses seen face to face, ever: until then the pages do not name them. */
  met: string[];
  /** Secret ids found, ever: the wall of names. */
  names: string[];
  /** By room: the conditions it has been finished under. */
  shiftMarks: Record<string, ShiftId[]>;
}

export const newCollection = (): Collection => ({
  owned: [],
  equipped: {},
  chests: 0,
  chestRooms: [],
  met: [],
  names: [],
  shiftMarks: {},
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const unique = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s) => typeof s === 'string'))] : []);
export const parseShifts = (v: unknown): ShiftId[] => SHIFT_IDS.filter((id) => Array.isArray(v) && v.includes(id));

/** Field by field; a save from before collections starts an empty one. */
export function parseCollection(value: unknown): Collection {
  const v = isObject(value) ? value : {};
  const owned = unique(v.owned).filter((id) => cosmeticById(id));
  const equipped = isObject(v.equipped) ? v.equipped : {};
  return {
    owned,
    equipped: Object.fromEntries(
      COSMETIC_SLOTS.flatMap((slot) => {
        const id = equipped[slot];
        return typeof id === 'string' && owned.includes(id) && cosmeticById(id)?.slot === slot ? [[slot, id]] : [];
      }),
    ),
    chests: typeof v.chests === 'number' && Number.isFinite(v.chests) ? Math.max(0, Math.min(99, Math.floor(v.chests))) : 0,
    chestRooms: unique(v.chestRooms),
    met: unique(v.met),
    names: unique(v.names),
    shiftMarks: isObject(v.shiftMarks)
      ? Object.fromEntries(Object.entries(v.shiftMarks).map(([room, ids]) => [room, parseShifts(ids)]))
      : {},
  };
}

/** What just happened, as far as looks care. */
export interface Feat {
  boss?: string;
  fullSeals?: boolean;
  unlit?: boolean;
  shift?: boolean;
  names?: number;
}

const done = (look: Cosmetic, feat: Feat): boolean => {
  const deed = look.deed;
  switch (deed.kind) {
    case 'chest':
      return false;
    case 'boss':
      return feat.boss === deed.boss;
    case 'names':
      return (feat.names ?? 0) >= deed.count;
    default:
      return feat[deed.kind] === true;
  }
};

/** Hands over every look this feat earns; returns the new ones. */
export function earn(collection: Collection, feat: Feat): string[] {
  const newly = COSMETICS.filter((c) => done(c, feat) && !collection.owned.includes(c.id)).map((c) => c.id);
  collection.owned.push(...newly);
  return newly;
}

/** The looks a chest can still give: finite, never twice. */
export const chestPool = (collection: Collection): Cosmetic[] =>
  COSMETICS.filter((c) => c.deed.kind === 'chest' && !collection.owned.includes(c.id));

/** A room's first seal brings one chest, while there is anything left to find. */
export function awardChest(collection: Collection, levelId: string): boolean {
  if (collection.chestRooms.includes(levelId)) return false;
  collection.chestRooms.push(levelId);
  if (collection.chests >= chestPool(collection).length) return false;
  collection.chests++;
  return true;
}

/** `roll` in [0, 1): every remaining look has the same chance. */
export function openChest(collection: Collection, roll: number): string | null {
  const pool = chestPool(collection);
  if (collection.chests <= 0 || pool.length === 0) return null;
  const look = pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))]!;
  collection.chests--;
  collection.owned.push(look.id);
  return look.id;
}

export function wear(collection: Collection, slot: Cosmetic['slot'], id: string | null): void {
  if (id === null) delete collection.equipped[slot];
  else if (collection.owned.includes(id) && cosmeticById(id)?.slot === slot) collection.equipped[slot] = id;
}
