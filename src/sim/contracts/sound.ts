/**
 * The sound of the Dökümhane (V1-V3 §4). `sim/sound` owns the state; bosses, hearing, render and bots
 * read it through here. A raw `noise` or `footstep` becomes `sound` only if nothing covers it.
 */
import { distance, type Vec2 } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { EntityId } from './types';
import type { SimWorld } from './world';

declare module './events' {
  interface SimEventMap {
    /** What ears get. `via`: it came out of this conduit. */
    sound: { pos: Vec2; radius: number; sourceId: EntityId; kind: NoiseKind; via?: string };
    /** A player noise the hammer swallowed. */
    'sound:masked': { pos: Vec2; kind: NoiseKind };
    /** The hammer lifts; it strikes `inMs` later. */
    'hammer:raise': { hammerId: string; pos: Vec2; radius: number; inMs: number };
    /** It strikes: the player is silent inside `radius` for `windowMs`. */
    'hammer:strike': { hammerId: string; pos: Vec2; radius: number; windowMs: number };
    'hammer:broken': { hammerId: string; pos: Vec2 };
    'bell:rung': { bellId: string; pos: Vec2; byId: EntityId };
    /** Struck while cracked: only a dull knock. */
    'bell:dull': { bellId: string; pos: Vec2; byId: EntityId };
    'bell:cracked': { bellId: string; pos: Vec2; ms: number };
    'bell:mended': { bellId: string; pos: Vec2 };
    'request:hammer': { periodScale?: number; broken?: boolean };
    'request:bell-crack': { bellId: string; ms: number };
  }
}

export interface HammerView {
  readonly id: string;
  readonly pos: Readonly<Vec2>;
  readonly radius: number;
  readonly periodMs: number;
  readonly windowMs: number;
  readonly msToStrike: number;
  /** The player is covered inside the ring right now. */
  readonly masking: boolean;
  readonly broken: boolean;
}

export interface BellView {
  readonly id: string;
  readonly pos: Readonly<Vec2>;
  /** 0 when whole; otherwise it cannot ring for this long. */
  readonly crackedMs: number;
}

export type HammerState = { -readonly [K in keyof HammerView]: HammerView[K] } & {
  pos: Vec2;
  /** The level's period, before any boss quickens it. */
  basePeriodMs: number;
  sinceStrikeMs: number;
  /** Waits for the next tick so that it is announced by the sound system. */
  breaking: boolean;
};
export type BellState = { -readonly [K in keyof BellView]: BellView[K] } & { pos: Vec2 };

export const soundKey = defineStateKey('sound', () => ({
  hammers: [] as HammerState[],
  bells: [] as BellState[],
  /** Bells the running blade, or a bolt in flight, has already struck. */
  struck: [] as string[],
}));

/** True when a hammer blow covers the player's noise at this point. */
export function isMasked(world: SimWorld, pos: Readonly<Vec2>): boolean {
  return world.state.get(soundKey).hammers.some((h) => h.masking && distance(h.pos, pos) <= h.radius);
}
