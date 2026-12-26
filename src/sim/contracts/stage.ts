/**
 * The shadow stage (V1-V3 §5). Hayalî's mechanics own the state; render, audio, app and bots read it
 * here. The stolen shadow is not an actor.
 */
import type { Vec2 } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { EntityId } from './types';
import type { ActionView } from './view';
import type { SimWorld } from './world';

declare module './events' {
  interface SimEventMap {
    /** The stolen shadow swings or looses, as its owner did. */
    'shadow:attack': { actorId: EntityId; pos: Vec2; facing: number; attackId: string };
    /** A blade out of the dark caught it: the strings tangle. */
    'shadow:struck': { actorId: EntityId; pos: Vec2 };
    /** The cloth on this side billows before it takes that side. */
    'curtain:ripple': { actorId: EntityId; pos: Vec2; side: number; inMs: number };
    'hayali:swapped': { actorId: EntityId; from: Vec2; to: Vec2 };
    /** The end: it kneels, the player swallows their own shadow, the city lamps go out one by one. */
    'boss:finale': { actorId: EntityId; stage: 'kneel' | 'absorbed' | 'lamp-out' | 'done'; pos: Vec2 };
  }
}

export interface ShadowView {
  readonly pos: Readonly<Vec2>;
  readonly prevPos: Readonly<Vec2>;
  readonly facing: number;
  /** The blade it is replaying right now. */
  readonly action: ActionView | null;
  /** Its owner was in the dark then: it stands as it was. */
  readonly frozen: boolean;
}

export interface ShadowStageView {
  /** Hayalî's actor id. */
  readonly bossId: EntityId;
  /** Behind the cloth with no light behind it: nobody can see it. */
  readonly veiled: boolean;
  /** The lamp that throws its shadow; swallowing it cuts its strings. */
  readonly backlightLampId: string | null;
  readonly shadow: ShadowView | null;
}

export type ShadowState = { -readonly [K in keyof ShadowView]: ShadowView[K] } & { pos: Vec2; prevPos: Vec2 };

export const stageKey = defineStateKey('stage', () => ({
  view: null as null | {
    bossId: EntityId;
    veiled: boolean;
    backlightLampId: string | null;
    shadow: ShadowState | null;
  },
}));

/** The curtain's line: the middle of all the cloth, and which way is across it. */
export function curtainLine(world: SimWorld): { axis: 'x' | 'z'; at: number } | null {
  const rects = (world.level.screens ?? []).filter((s) => s.kind === 'perde').map((s) => s.rect);
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const z0 = Math.min(...rects.map((r) => r.z));
  const z1 = Math.max(...rects.map((r) => r.z + r.d));
  // A curtain longer in x divides the stage in z.
  return x1 - x0 >= z1 - z0 ? { axis: 'z', at: (z0 + z1) / 2 } : { axis: 'x', at: (x0 + x1) / 2 };
}

type Line = NonNullable<ReturnType<typeof curtainLine>>;

export const sideOf = (line: Line, p: Readonly<Vec2>): number => (p[line.axis] >= line.at ? 1 : -1);

export const mirrored = (line: Line, p: Readonly<Vec2>): Vec2 =>
  line.axis === 'z' ? { x: p.x, z: 2 * line.at - p.z } : { x: 2 * line.at - p.x, z: p.z };

export const mirroredFacing = (line: Line, facing: number): number => (line.axis === 'z' ? Math.PI - facing : -facing);
