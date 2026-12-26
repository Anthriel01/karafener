/**
 * Owner: engineer D. Local-only play records for tuning: boss attempts, time, causes of death and how
 * often each enemy attack was seen and landed. Stored in this browser and exported by hand as a file;
 * nothing is ever sent.
 */
import type { SimEvent } from '../sim/contracts/events';
import { PLAYER_ID } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import type { SaveStorage } from './save';

export const TELEMETRY_KEY = 'karafener:telemetry';
const MAX_DEATHS = 400;

export interface Telemetry {
  version: 1;
  bosses: Record<string, { attempts: number; wins: number; fightMs: number }>;
  levels: Record<string, { ms: number; deaths: number }>;
  deaths: { level: string; attackId: string | null; by: string | null; atMs: number; when: string }[];
  attacks: Record<string, { seen: number; hit: number }>;
}

const empty = (): Telemetry => ({ version: 1, bosses: {}, levels: {}, deaths: [], attacks: {} });

function parse(text: string | null): Telemetry {
  if (!text) return empty();
  try {
    const data = JSON.parse(text) as Partial<Telemetry>;
    if (data.version !== 1 || !data.bosses || !data.levels || !Array.isArray(data.deaths) || !data.attacks) {
      return empty();
    }
    return data as Telemetry;
  } catch {
    return empty();
  }
}

export function createTelemetry(storage: () => SaveStorage, now: () => Date = () => new Date()) {
  let data: Telemetry;
  try {
    data = parse(storage().getItem(TELEMETRY_KEY));
  } catch {
    data = empty();
  }
  let roomMs = 0;
  /** The boss met in the current run, once the fight has begun. */
  let fight: string | null = null;

  const level = (id: string) => (data.levels[id] ??= { ms: 0, deaths: 0 });
  const boss = (id: string) => (data.bosses[id] ??= { attempts: 0, wins: 0, fightMs: 0 });
  const attack = (id: string) => (data.attacks[id] ??= { seen: 0, hit: 0 });

  function begin(defId: string): void {
    if (fight) return;
    fight = defId;
    boss(defId).attempts++;
  }

  return {
    get data(): Readonly<Telemetry> {
      return data;
    },
    newRun(): void {
      roomMs = 0;
      fight = null;
    },
    tick(ms: number, view: WorldView): void {
      roomMs += ms;
      level(view.level.id).ms += ms;
      if (fight) boss(fight).fightMs += ms;
    },
    record(events: readonly SimEvent[], view: WorldView): void {
      const actor = (id: number) => view.actors.find((a) => a.id === id);
      for (const e of events) {
        switch (e.type) {
          case 'awareness:changed': {
            const a = actor(e.actorId);
            if (a?.isBoss && (e.to === 'alerted' || e.to === 'startled' || e.to === 'searching')) begin(a.defId);
            break;
          }
          case 'attack:started':
            if (e.actorId !== PLAYER_ID) attack(e.attackId).seen++;
            break;
          case 'hit': {
            if (e.targetId === PLAYER_ID) attack(e.attackId).hit++;
            const a = actor(e.targetId) ?? actor(e.sourceId);
            if (a?.isBoss) begin(a.defId);
            break;
          }
          case 'death':
            if (fight === e.defId) {
              boss(fight).wins++;
              fight = null;
            }
            break;
          case 'player:died':
            level(view.level.id).deaths++;
            data.deaths.push({
              level: view.level.id,
              attackId: e.attackId,
              by: e.byId === null ? null : (actor(e.byId)?.defId ?? null),
              atMs: Math.round(roomMs),
              when: now().toISOString(),
            });
            if (data.deaths.length > MAX_DEATHS) data.deaths.splice(0, data.deaths.length - MAX_DEATHS);
            fight = null;
            break;
        }
      }
    },
    flush(): void {
      try {
        storage().setItem(TELEMETRY_KEY, JSON.stringify(data));
      } catch {
        // Best effort, like the save.
      }
    },
    exportJson: (): string => JSON.stringify({ game: 'karafener', exportedAt: now().toISOString(), ...data }, null, 2),
  };
}

export type TelemetryStore = ReturnType<typeof createTelemetry>;
