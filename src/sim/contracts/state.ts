/** Mutable entity state owned by the sim. Systems write these; everyone else sees the `*View` types. */
import type { StateBag } from '../../core/stateBag';
import type { BossDef, EnemyDef, LampDef } from './content';
import type { PatrolPoint } from './level';
import type { PlayerStats } from './profile';
import type {
  ActionView,
  ActorView,
  EchoView,
  LampView,
  LightPoolView,
  PlayerView,
  ProjectileView,
  ScreenView,
} from './view';
import type { EntityId, LightBand, Vec2 } from './types';

export type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export type ActionState = Mutable<Omit<ActionView, 'durations'>> & {
  durations: { windup: number; active: number; recover: number };
};

/**
 * Per-tick movement restrictions. Reset by the frame system at the start of every tick;
 * systems that run before `movement` (abilities, ai, bosses, combat) set them again each tick.
 */
export interface MotionControl {
  /** Multiplies the body's desired velocity; 0 roots it. */
  speedScale: number;
  /** Velocity (m/s) that replaces normal movement (dash, lunge, knockback). */
  override: Vec2 | null;
  /** Facing that replaces the normal one (locked attack direction). */
  faceOverride: number | null;
}

/** What an actor wants to do. Written by ai/bosses, consumed by movement and combat. Persists across ticks. */
export interface ActorIntent {
  /** Desired velocity, m/s. */
  move: Vec2;
  /** Desired facing; null means "face the movement direction". */
  face: number | null;
  /** AttackDef id to start; combat clears it once handled. */
  attack: string | null;
}

interface BodyMutable {
  pos: Vec2;
  prevPos: Vec2;
  velocity: Vec2;
  action: ActionState | null;
  motion: MotionControl;
  /** Module-private scratch storage (see core/stateBag). */
  state: StateBag;
}

export type PlayerState = Omit<
  Mutable<PlayerView>,
  keyof BodyMutable | 'aim' | 'upgrades' | 'pendingUpgradeChoices'
> &
  BodyMutable & {
    aim: Vec2;
    upgrades: string[];
    pendingUpgradeChoices: string[];
    /** Current numbers after upgrades. */
    stats: PlayerStats;
    /** Minimum light band this tick (e.g. 2 while mending). Reset by the frame system. */
    bandFloor: LightBand;
  };

export type ActorState = Omit<Mutable<ActorView>, keyof BodyMutable | 'lastKnown'> &
  BodyMutable & {
    lastKnown: Vec2 | null;
    /** Level spawn id; stable across runs, used for XP claim ids and lamp keepers. */
    spawnId: string;
    def: EnemyDef | BossDef;
    intent: ActorIntent;
    patrol: readonly PatrolPoint[];
  };

export type LampState = Omit<Mutable<LampView>, 'pos'> & {
  pos: Vec2;
  def: LampDef;
  /** Actor responsible for this lamp, if any. */
  keeperId: EntityId | null;
  /** Relight time set when a card made this snuff harder to undo; default `def.relightMs`. */
  relightMs?: number;
};

export type ProjectileState = Omit<Mutable<ProjectileView>, 'pos' | 'prevPos'> & {
  pos: Vec2;
  prevPos: Vec2;
  /** m/s */
  velocity: Vec2;
  travelledM: number;
  /** Draw strength 0..1 it was fired with. */
  power: number;
  /** Remaining time once stuck. */
  ttlMs: number;
};

export type LightPoolState = Omit<Mutable<LightPoolView>, 'pos'> & {
  pos: Vec2;
  /** Embers absorbing it yields; 1 when absent. */
  embers?: number;
};
export type ScreenState = Mutable<ScreenView>;
export type EchoState = Omit<Mutable<EchoView>, 'pos'> & { pos: Vec2 };
