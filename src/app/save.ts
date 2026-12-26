/**
 * Owner: engineer D. Versioned localStorage save. Older versions are migrated; anything unreadable
 * falls back to a fresh save (the broken text is kept aside under `SAVE_KEY:bad`).
 */
import type { Locale } from '../content/strings';
import { createProfile } from '../sim/progression';
import { MAX_LEVEL, type EchoRecord, type PlayerProfile } from '../sim/contracts/profile';
import { SEAL_IDS } from '../sim/contracts/seals';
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
  /** Bosses whose card has been shown. */
  met: string[];
  /** The run's dice; 0 in saves from before runs had their own. */
  seed: number;
  /** Times each room has been entered, by level id. */
  attempts: Record<string, number>;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  settings: Settings;
  run: RunSave | null;
  /** Keys the player has used once: their floor hints are over. */
  usedKeys: string[];
}

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const defaultSettings = (language: Locale = 'tr'): Settings => ({
  language,
  barks: true,
  master: 0.8,
  music: 0.7,
  sfx: 0.9,
  screenShake: true,
  reduceFlashes: false,
  sneakMode: 'hold',
});

export const newStats = (): RunStats => ({ playMs: 0, deaths: 0, lampsSnuffed: 0, takedowns: 0, alarms: 0 });

export const newRunSave = (levelId: string, seed = 0): RunSave => ({
  levelId,
  profile: createProfile(),
  stats: newStats(),
  met: [],
  seed,
  attempts: {},
});

export const newSave = (language?: Locale): SaveData => ({
  version: SAVE_VERSION,
  settings: defaultSettings(language),
  run: null,
  usedKeys: [],
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const MAX_XP = 1e6;

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s) => typeof s === 'string') : []);
const volume = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
/** A finite number forced into range; anything else is the fallback. */
const within = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const count = (v: unknown, min: number, max: number) => Math.floor(within(v, min, max, min));

function parseEcho(v: unknown): EchoRecord[] {
  if (!isObject(v) || typeof v.id !== 'string' || typeof v.levelId !== 'string' || !isObject(v.pos)) return [];
  const { x, z } = v.pos;
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return [];
  const embers = count(v.embers, 0, 99);
  return [{ id: v.id, levelId: v.levelId, pos: { x, z }, embers, mendCharges: count(v.mendCharges, 0, 99) }];
}

/** Field by field: what can be read is kept, the rest starts fresh. */
function parseProfile(v: Record<string, unknown>): PlayerProfile {
  const c = v.checkpoint;
  const record = (value: unknown) => (isObject(value) ? Object.entries(value) : []);
  return {
    level: count(v.level, 1, MAX_LEVEL),
    xp: count(v.xp, 0, MAX_XP),
    upgrades: strings(v.upgrades),
    claimedXp: strings(v.claimedXp),
    shortcuts: strings(v.shortcuts),
    secrets: strings(v.secrets),
    checkpoint:
      isObject(c) && typeof c.levelId === 'string' && typeof c.checkpointId === 'string'
        ? { levelId: c.levelId, checkpointId: c.checkpointId }
        : null,
    echoes: Array.isArray(v.echoes) ? v.echoes.flatMap(parseEcho) : [],
    deaths: count(v.deaths, 0, 1e6),
    completed: v.completed === true,
    seals: Object.fromEntries(
      record(v.seals).flatMap(([level, ids]) =>
        Array.isArray(ids) ? [[level, SEAL_IDS.filter((id) => ids.includes(id))]] : [],
      ),
    ),
    bossBest: Object.fromEntries(
      record(v.bossBest).flatMap(([level, left]) =>
        typeof left === 'number' && Number.isFinite(left) ? [[level, within(left, 0, 1, 1)]] : [],
      ),
    ),
    pendingUpgradeChoices: strings(v.pendingUpgradeChoices),
  };
}

/** Same data, whatever the key order. */
function same(a: unknown, b: unknown): boolean {
  if (!isObject(a) && !Array.isArray(a)) return a === b;
  if (typeof b !== 'object' || b === null) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => same((a as never)[k], (b as never)[k]));
}

/** Field by field: one bad setting does not reset the others. */
function parseSettings(value: unknown, language: Locale): Settings {
  const fresh = defaultSettings(language);
  const v = isObject(value) ? value : {};
  return {
    language: v.language === 'tr' || v.language === 'en' ? v.language : fresh.language,
    barks: flag(v.barks, fresh.barks),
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

/** Profile fields added after version 2 first shipped. */
const withNewFields = (profile: Record<string, unknown>) => ({
  seals: {},
  bossBest: {},
  pendingUpgradeChoices: [],
  ...profile,
});

const parseAttempts = (value: unknown): Record<string, number> =>
  isObject(value) ? Object.fromEntries(Object.entries(value).map(([level, n]) => [level, count(n, 0, 1e6)])) : {};

interface Read {
  data: SaveData;
  /** Something had to be repaired or dropped. */
  damaged: boolean;
}

function parseRun(value: unknown): { run: RunSave | null; damaged: boolean } {
  if (value === null || value === undefined) return { run: null, damaged: false };
  if (!isObject(value) || !isObject(value.profile)) return { run: null, damaged: true };
  const profile = parseProfile(value.profile);
  // An empty level id means "start level"; the app resolves unknown ids.
  const levelId = typeof value.levelId === 'string' ? value.levelId : (profile.checkpoint?.levelId ?? '');
  const run = {
    levelId,
    profile,
    stats: parseStats(value.stats),
    met: strings(value.met),
    seed: count(value.seed, 0, 0xffffffff),
    attempts: parseAttempts(value.attempts),
  };
  return { run, damaged: levelId !== value.levelId || !same(withNewFields(value.profile), profile) };
}

/** Version 1 was `{ version, profile, settings: { muted } }`. */
function fromVersion1(data: Record<string, unknown>): Record<string, unknown> | null {
  if (!isObject(data.profile)) return null;
  const profile = parseProfile(data.profile);
  // Nothing in it could be read: keep the text aside and start clean.
  if (!same(withNewFields(data.profile), profile)) return null;
  const muted = isObject(data.settings) && data.settings.muted === true;
  const started = profile.level > 1 || profile.xp > 0 || profile.checkpoint !== null;
  return {
    version: 2,
    settings: muted ? { ...defaultSettings(), master: 0 } : defaultSettings(),
    run: started ? { levelId: profile.checkpoint?.levelId ?? '', profile, stats: newStats(), met: [] } : null,
  };
}

function read(text: string, language: Locale): Read | null {
  try {
    let data: unknown = JSON.parse(text);
    if (isObject(data) && data.version === 1) data = fromVersion1(data);
    if (!isObject(data) || data.version !== SAVE_VERSION) return null;
    const usedKeys = strings(data.usedKeys);
    const { run, damaged } = parseRun(data.run);
    return { data: { version: SAVE_VERSION, settings: parseSettings(data.settings, language), run, usedKeys }, damaged };
  } catch {
    return null;
  }
}

/** `null` when the text is not a save this version understands. */
export const readSave = (text: string, language: Locale = 'tr'): SaveData | null => read(text, language)?.data ?? null;

/** Storage access can throw (private mode, blocked site data). */
export function loadSave(storage: () => SaveStorage, language: Locale = 'tr'): SaveData {
  try {
    const text = storage().getItem(SAVE_KEY);
    if (text === null) return newSave(language);
    const result = read(text, language);
    // Keep the damaged text: it will be overwritten by the next save.
    if (!result || result.damaged) storage().setItem(`${SAVE_KEY}:bad`, text);
    return result?.data ?? newSave(language);
  } catch {
    return newSave(language);
  }
}

export function writeSave(storage: () => SaveStorage, data: SaveData): void {
  try {
    storage().setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Saving is best effort; the run continues.
  }
}
