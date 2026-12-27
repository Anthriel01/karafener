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

/** Stops movement, lets light through. `perde`: a sight line only finds a figure in lit light on the far side; a dagger tears it open. `kafes`: sight passes within 3 m. */
export interface ScreenDef {
  id: string;
  kind: 'perde' | 'kafes';
  rect: Rect;
  /** False: the player's blade does not open this cloth (a stage curtain, torn by its own fight). */
  tearable?: boolean;
}

/** Copper gutter: a noise near one end comes out of the other. */
export interface ConduitDef {
  id: string;
  a: Vec2;
  b: Vec2;
}

/** Forge hammer: every blow masks the player's noise inside `radius` for `windowMs`. */
export interface HammerDef {
  id: string;
  pos: Vec2;
  periodMs: number;
  windowMs: number;
  radius: number;
}

/** A hanging bell that can be rung by a dagger, an arrow or a boss. */
export interface BellDef {
  id: string;
  pos: Vec2;
}

/** A way opened from its far side: `gate` is one of the room's blockers until the player stands in `trigger`. */
export interface ShortcutDef {
  id: string;
  trigger: Rect;
  gate: BlockerDef;
}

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
  shortcuts?: ShortcutDef[];
  /** Set only on a run's own copy of a room: the room it was copied from, which is what gets drawn. */
  room?: LevelDef;
  props: { asset: string; pos: Vec2; y?: number; rot?: number; scale?: number }[];
  /** `type` is a LampDef id; `keeper` is the spawn id responsible for relighting it; `rope`: its rope can be cut for good. */
  lamps: { id: string; type: string; pos: Vec2; keeper?: string; rope?: boolean }[];
  screens?: ScreenDef[];
  conduits?: ConduitDef[];
  hammers?: HammerDef[];
  bells?: BellDef[];
  /** Lantern law: before the night bell a walking player with a full lantern passes for a lamplighter. */
  curfew?: { bellAtMs: number };
  /** Long darkness wakes something here. */
  zemheri?: boolean;
  spawns: SpawnDef[];
  playerStart: { pos: Vec2; facing: number };
  /** `to` is a level id or "end". */
  exits: { rect: Rect; to: string; requires?: 'none' | 'boss' }[];
  checkpoints: { id: string; pos: Vec2 }[];
  secrets?: { id: string; pos: Vec2 }[];
  hints?: { rect: Rect; key: string; text: string }[];
}
