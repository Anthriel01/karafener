/**
 * The shadows' return (DESIGN §12): when the Lamplighter goes out, every try made in that arena
 * walks it once more, all together, and then they flow into the lantern. This file only remembers
 * and replays paths; the renderer draws them.
 */
import type { ShadeFrame } from '../render/vfx/shades';
import type { Vec2 } from '../sim/contracts/types';

/** One sample every this many sim ticks (10 Hz at 60). */
export const SHADE_EVERY_TICKS = 6;
/** Most tries kept per arena. */
export const SHADE_TRIES = 12;
/** Only the end of a try is kept: 24 s of it. */
export const SHADE_SAMPLES = 240;
const SHADE_HZ = 10;

/** A path as [x, z, x, z, …] in centimetres, so twelve tries stay a few dozen KB in the save. */
export type ShadeTrack = number[];

export const playback = { walkMs: 4400, gatherMs: 1400, totalMs: 5800 } as const;

export function createShadeRecorder() {
  let track: ShadeTrack = [];
  return {
    /** Call once per sim tick while the fight is on. */
    sample(tick: number, pos: Readonly<Vec2>): void {
      if (tick % SHADE_EVERY_TICKS !== 0) return;
      track.push(Math.round(pos.x * 100), Math.round(pos.z * 100));
      if (track.length > SHADE_SAMPLES * 2) track.splice(0, track.length - SHADE_SAMPLES * 2);
    },
    reset(): void {
      track = [];
    },
    /** Puts the try that just ended on the pile; a step or two is not a try. */
    commit(pile: readonly ShadeTrack[]): ShadeTrack[] {
      const ended = track;
      track = [];
      if (ended.length < SHADE_HZ * 2) return [...pile];
      return [...pile, ended].slice(-SHADE_TRIES);
    },
  };
}

export type ShadeRecorder = ReturnType<typeof createShadeRecorder>;

/** Whatever a save holds: only even-length lists of finite numbers survive, newest twelve. */
export function parseTracks(value: unknown): ShadeTrack[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (t): t is ShadeTrack =>
        Array.isArray(t) && t.length >= 4 && t.length % 2 === 0 && t.every((n) => Number.isFinite(n)),
    )
    .map((t) => t.slice(-SHADE_SAMPLES * 2))
    .slice(-SHADE_TRIES);
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);

/**
 * Where every shadow is `ms` into the replay. Each path is squeezed into the same few seconds, so
 * they start together and end together; then all are pulled to `lantern`.
 */
export function shadeFrames(tracks: readonly ShadeTrack[], ms: number, lantern: Readonly<Vec2>): ShadeFrame[] {
  const walk = clamp(ms / playback.walkMs);
  const gather = ease(clamp((ms - playback.walkMs) / playback.gatherMs));
  const fadeIn = clamp(ms / 500);
  return tracks.map((track) => {
    const samples = track.length / 2;
    const at = walk * (samples - 1);
    const i = Math.min(samples - 2, Math.floor(at));
    const k = at - i;
    const ax = track[i * 2]! / 100;
    const az = track[i * 2 + 1]! / 100;
    const bx = track[i * 2 + 2]! / 100;
    const bz = track[i * 2 + 3]! / 100;
    const x = ax + (bx - ax) * k;
    const z = az + (bz - az) * k;
    const moving = Math.hypot(bx - ax, bz - az) > 0.02;
    const facing = gather > 0 || !moving ? Math.atan2(lantern.x - x, lantern.z - z) : Math.atan2(bx - ax, bz - az);
    return {
      x: x + (lantern.x - x) * gather,
      z: z + (lantern.z - z) * gather,
      facing,
      alpha: fadeIn * (1 - ease(clamp((gather - 0.7) / 0.3))),
      gather,
      walked: ms / 1000,
    };
  });
}
