/** Staged moments as data, and the pure decisions behind them. */
import type { PlayerView, WorldView } from '../sim/contracts/view';
import type { SoundId } from './sounds';

export type PeakId = 'boss-final' | 'boss-absorb' | 'upgrade' | 'secret';

/** Silence, then the peak (DESIGN §10: 160-280 ms). Normal lamp absorption has none. */
export const PEAKS: Readonly<Record<PeakId, { hushMs: number; sound: SoundId }>> = {
  'boss-final': { hushMs: 280, sound: 'boss-final' },
  'boss-absorb': { hushMs: 200, sound: 'extinguish' },
  upgrade: { hushMs: 180, sound: 'level-up' },
  secret: { hushMs: 160, sound: 'secret' },
};

/** Near escape: muffled, a heartbeat, then a breath. Seconds from the moment. */
export const NEAR_MISS = { muffleHz: 650, muffleS: 0.25, heartbeatS: 0, breathS: 0.45 } as const;

/** The death moment (DESIGN §11), seconds from the fatal blow. */
export const DEATH_CUES: readonly { at: number; sound: SoundId; gain?: number }[] = [
  { at: 0, sound: 'death-low' },
  { at: 0.5, sound: 'snuff', gain: 0.5 },
  { at: 0.75, sound: 'snuff', gain: 0.35 },
  { at: 1.0, sound: 'snuff', gain: 0.25 },
  { at: 1.7, sound: 'breath' },
  { at: 1.85, sound: 'death-bell' },
];
export const SINK_S = 0.45;

export const LOW_HP = 20;
export const BOSS_BRINK = 0.1;

export const lastBreath = (player: Pick<PlayerView, 'alive' | 'hp'>): boolean => player.alive && player.hp < LOW_HP;

export const bossBrink = (actors: WorldView['actors']): boolean =>
  actors.some((a) => a.isBoss && a.alive && a.hp < a.maxHp * BOSS_BRINK);
