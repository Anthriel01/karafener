/**
 * Level definition. A level spans x ∈ [0, size.w], z ∈ [0, size.d]; that rectangle is the hard boundary.
 * Facings are radians (0 = +z).
 */
import type { Rect, Vec2 } from './types';

/** `low` stops movement and hides a sneaking player; `high` also blocks sight and light. */
export type BlockerHeight = 'low' | 'high';

export interface BlockerDef {
  rect: Rect;
  height: BlockerHeight;
  /** Environment skin that fills this rect (see content/environment). Omitted: an invisible collider. */
  skin?: string;
}

export interface PatrolPoint {
  pos: Vec2;
  /** Pause at this point, ms. */
  waitMs?: number;
  /** Facing to look at while paused, radians. */
  look?: number;
}

export interface SpawnDef {
  id: string;
  /** EnemyDef or BossDef id. */
  def: string;
  pos: Vec2;
  facing: number;
  patrol?: PatrolPoint[];
}

/** Absolute elevations. Ramps interpolate along the positive axis, including both ends. */
export type TerrainPatch =
  | { kind: 'platform'; rect: Rect; y: number }
  | { kind: 'ramp'; rect: Rect; axis: 'x' | 'z'; from: number; to: number };

export interface LevelDef {
  terrain?: TerrainPatch[];
  id: string;
  /** Player-facing name (from content/strings). */
  name: string;
  size: { w: number; d: number };
  theme: string;
  /** `y` is the floor elevation in metres. */
  floors: { asset: string; rect: Rect; y?: number }[];
  blockers: BlockerDef[];
  props: { asset: string; pos: Vec2; y?: number; rot?: number; scale?: number }[];
  /** `type` is a LampDef id; `keeper` is the spawn id responsible for relighting it. */
  lamps: { id: string; type: string; pos: Vec2; keeper?: string }[];
  spawns: SpawnDef[];
  playerStart: { pos: Vec2; facing: number };
  /** `to` is a level id or "end". */
  exits: { rect: Rect; to: string; requires?: 'none' | 'boss' }[];
  checkpoints: { id: string; pos: Vec2 }[];
  secrets?: { id: string; pos: Vec2 }[];
  hints?: { rect: Rect; key: string; text: string }[];
}
