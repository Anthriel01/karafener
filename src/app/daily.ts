/**
 * "Aynı Gece" (DESIGN §10): once a day, the same room and two conditions for everyone, worked out
 * from the date alone. No server; the result is one line that gives nothing away.
 */
import { SHIFT_IDS, type ShiftId } from '../content/modifiers';
import { roomSeed } from './seed';

export interface DailyState {
  date: string;
  playMs: number;
  deaths: number;
  /** The finished result, `null` while it is still being played. */
  line: string | null;
}

/** The player's own calendar day. */
export function dateKey(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export interface DailyPick {
  levelId: string;
  shifts: ShiftId[];
  seed: number;
}

export function dailyPick(date: string, rooms: readonly string[]): DailyPick | null {
  if (rooms.length === 0) return null;
  const seed = roomSeed(0x5a17, date, 0);
  const skip = (seed >>> 8) % SHIFT_IDS.length;
  return { levelId: rooms[seed % rooms.length]!, shifts: SHIFT_IDS.filter((_, i) => i !== skip), seed };
}

/** Today's record: yesterday's is forgotten, with no mark against the player. */
export const todays = (state: DailyState | null, date: string): DailyState =>
  state?.date === date ? state : { date, playMs: 0, deaths: 0, line: null };

export function parseDaily(value: unknown): DailyState | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0);
  if (typeof v.date !== 'string') return null;
  return { date: v.date, playMs: number(v.playMs), deaths: number(v.deaths), line: typeof v.line === 'string' ? v.line : null };
}
