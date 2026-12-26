/**
 * Owner: engineer D. Versioned localStorage save. Older versions are migrated; anything unreadable
 * falls back to a fresh save (the broken text is kept aside under `SAVE_KEY:bad`).
 */
import { createProfile } from '../sim/progression';
import type { PlayerProfile } from '../sim/contracts/profile';
import type { Settings } from '../ui/types';

export const SAVE_KEY = 'karafener:save';
export const SAVE_VERSION = 2;

export interface RunStats {
  playMs: number;
  deaths: number;
  lampsSnuffed: number;
  takedowns: number;
  alarms: number;
}

/** A game in progress: where it is and what the player has. */
export interface RunSave {
  levelId: string;
  profile: PlayerProfile;
  stats: RunStats;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  settings: Settings;
  run: RunSave | null;
}

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const defaultSettings = (): Settings => ({
  master: 0.8,
  music: 0.7,
  sfx: 0.9,
  screenShake: true,
  reduceFlashes: false,
  sneakMode: 'hold',
});

export const newStats = (): RunStats => ({ playMs: 0, deaths: 0, lampsSnuffed: 0, takedowns: 0, alarms: 0 });

export const newRunSave = (levelId: string): RunSave => ({ levelId, profile: createProfile(), stats: newStats() });

export const newSave = (): SaveData => ({ version: SAVE_VERSION, settings: defaultSettings(), run: null });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every field must have the same kind of value as in a fresh profile. */
function isProfile(value: unknown): value is PlayerProfile {
  if (!isObject(value)) return false;
  return Object.entries(createProfile()).every(([key, fresh]) => {
    const v = value[key];
    if (key === 'checkpoint') return v === null || isObject(v);
    if (Array.isArray(fresh)) return Array.isArray(v);
    if (typeof fresh === 'number') return Number.isFinite(v);
    return typeof v === typeof fresh;
  });
}

const volume = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** Field by field: one bad setting does not reset the others. */
function parseSettings(value: unknown): Settings {
  const fresh = defaultSettings();
  const v = isObject(value) ? value : {};
  return {
    master: volume(v.master, fresh.master),
    music: volume(v.music, fresh.music),
    sfx: volume(v.sfx, fresh.sfx),
    screenShake: flag(v.screenShake, fresh.screenShake),
    reduceFlashes: flag(v.reduceFlashes, fresh.reduceFlashes),
    sneakMode: v.sneakMode === 'toggle' ? 'toggle' : 'hold',
  };
}

function parseStats(value: unknown): RunStats {
  const stats = newStats();
  if (!isObject(value)) return stats;
  for (const key of Object.keys(stats) as (keyof RunStats)[]) {
    const v = value[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) stats[key] = v;
  }
  return stats;
}

function parseRun(value: unknown): RunSave | null {
  if (!isObject(value) || !isProfile(value.profile) || typeof value.levelId !== 'string') return null;
  return { levelId: value.levelId, profile: value.profile, stats: parseStats(value.stats) };
}

/** Version 1 was `{ version, profile, settings: { muted } }`. */
function fromVersion1(data: Record<string, unknown>): Record<string, unknown> | null {
  const profile = data.profile;
  if (!isProfile(profile)) return null;
  const muted = isObject(data.settings) && data.settings.muted === true;
  const started = profile.level > 1 || profile.xp > 0 || profile.checkpoint !== null;
  return {
    version: 2,
    settings: muted ? { ...defaultSettings(), master: 0 } : defaultSettings(),
    // An empty level id means "start level"; the app resolves unknown ids.
    run: started ? { levelId: profile.checkpoint?.levelId ?? '', profile, stats: newStats() } : null,
  };
}

/** `null` when the text is not a save this version understands. */
export function readSave(text: string): SaveData | null {
  try {
    let data: unknown = JSON.parse(text);
    if (isObject(data) && data.version === 1) data = fromVersion1(data);
    if (!isObject(data) || data.version !== SAVE_VERSION) return null;
    return { version: SAVE_VERSION, settings: parseSettings(data.settings), run: parseRun(data.run) };
  } catch {
    return null;
  }
}

/** Storage access can throw (private mode, blocked site data). */
export function loadSave(storage: () => SaveStorage): SaveData {
  try {
    const text = storage().getItem(SAVE_KEY);
    if (text === null) return newSave();
    const data = readSave(text);
    if (data) return data;
    // Keep the unreadable text: it will be overwritten by the next save.
    storage().setItem(`${SAVE_KEY}:bad`, text);
    return newSave();
  } catch {
    return newSave();
  }
}

export function writeSave(storage: () => SaveStorage, data: SaveData): void {
  try {
    storage().setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Saving is best effort; the run continues.
  }
}
