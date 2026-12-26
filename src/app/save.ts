/** Owner: engineer D. Versioned localStorage save; anything unreadable falls back to a fresh save. */
import { createProfile } from '../sim/progression';
import type { PlayerProfile } from '../sim/contracts/profile';

export const SAVE_KEY = 'karafener:save';
export const SAVE_VERSION = 1;

export interface SaveData {
  version: typeof SAVE_VERSION;
  profile: PlayerProfile;
  settings: { muted: boolean };
}

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const newSave = (): SaveData => ({ version: SAVE_VERSION, profile: createProfile(), settings: { muted: false } });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every field must have the same kind of value as in a fresh profile. */
function isProfile(value: unknown): value is PlayerProfile {
  if (!isObject(value)) return false;
  return Object.entries(createProfile()).every(([key, fresh]) => {
    const v = value[key];
    if (key === 'checkpoint') return v === null || isObject(v);
    if (Array.isArray(fresh)) return Array.isArray(v);
    return typeof v === typeof fresh;
  });
}

export function parseSave(text: string | null): SaveData {
  if (text === null) return newSave();
  try {
    const data: unknown = JSON.parse(text);
    if (!isObject(data) || data.version !== SAVE_VERSION || !isProfile(data.profile)) return newSave();
    const settings = isObject(data.settings) ? data.settings : {};
    return { version: SAVE_VERSION, profile: data.profile, settings: { muted: settings.muted === true } };
  } catch {
    return newSave();
  }
}

/** Storage access can throw (private mode, blocked site data). */
export function loadSave(storage: () => SaveStorage): SaveData {
  try {
    return parseSave(storage().getItem(SAVE_KEY));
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
