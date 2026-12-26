/** Helpers for animsets: clip entries built from the data the asset tool measured. */
import type { AnimClipDef, AnimSetDef } from '../../../sim/contracts/content';
import { balance } from '../../balance';
import measured from './clips.json';

const { blendMs, attackBlendMs } = balance.presentation;

/** Extra, render-only fields on top of the shared AnimClipDef. All positions are 0..1 in the clip. */
export interface ClipDef extends AnimClipDef {
  /** Where an action starts in the clip (skips long lead-ins). */
  start?: number;
  /** Farthest wind-back; reached at `hold` of the windup and read as the telegraph. */
  apex?: number;
  /** End of the follow-through, reached when `active` ends. */
  follow?: number;
  /** Where the recovery ends. */
  end?: number;
  /** Fraction of the windup spent getting to `apex`. */
  hold?: number;
  /** Cycle offset that lines up footfalls across gaits. */
  phase?: number;
  /** Playback multiplier for loops and one-shots that are not time-warped. */
  rate?: number;
  /** Multiplies the vertical hip travel (tames the jump in a jump attack). */
  lift?: number;
  /** Action entry to play once when this action runs out on its own (reload after a shot). */
  then?: string;
  thenMs?: number;
  /** A full-body action whose stance stays on the floor: the clip moves the body, the feet step. */
  feet?: 'plant';
}

export interface CharacterAnimSet extends AnimSetDef {
  actions: Record<string, ClipDef>;
}

export type ClipName = keyof typeof measured;

interface Measured {
  duration: number;
  speed?: number;
  phase?: number;
  apex?: number;
  contact?: number;
  follow?: number;
}

export const clipInfo = (clip: ClipName): Measured => measured[clip];

export const loop = (clip: ClipName, extra: Partial<ClipDef> = {}): ClipDef => ({
  clip,
  contact: 0,
  fadeMs: blendMs,
  layer: 'full',
  loop: true,
  ...extra,
});

export const once = (clip: ClipName, extra: Partial<ClipDef> = {}): ClipDef => loop(clip, { loop: false, ...extra });

/** A locomotion cycle. `strideSpeed` is the measured ground speed of the planted feet, in metres. */
export const gait = (clip: ClipName, scale: number): ClipDef => {
  const info = clipInfo(clip);
  return loop(clip, { strideSpeed: (info.speed ?? 1) * scale, phase: info.phase ?? 0 });
};

/** A strike: apex, contact and follow-through come from the measured weapon velocity. */
export const swing = (clip: ClipName, extra: Partial<ClipDef> = {}): ClipDef => {
  const info = clipInfo(clip);
  return once(clip, {
    apex: info.apex ?? 0.25,
    contact: info.contact ?? 0.4,
    follow: info.follow ?? 0.55,
    fadeMs: attackBlendMs,
    ...extra,
  });
};
