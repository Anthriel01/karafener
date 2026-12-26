/** The mutable world every system works on. Implemented by `sim/world/World.ts`. */
import type { EventQueue } from '../../core/eventQueue';
import type { Rng } from '../../core/rng';
import type { StateBag } from '../../core/stateBag';
import type { Balance } from './balance';
import type { ContentIndex } from './content';
import type { NoiseKind, SimEventMap } from './events';
import type { LevelDef, SpawnDef } from './level';
import type { Modifiers } from './modifiers';
import type { PlayerProfile } from './profile';
import type { SimServices } from './services';
import type {
  ActorState,
  EchoState,
  LampState,
  LightPoolState,
  PlayerState,
  ProjectileState,
  ScreenState,
} from './state';
import type { AbsorbPreview, CurfewView, DetectionView, LightPoolSource, WorldView } from './view';
import type { EntityId, Rect, Vec2 } from './types';

export interface LightPoolSpec {
  pos: Vec2;
  radius: number;
  intensity: number;
  ttlMs: number;
  source: LightPoolSource;
}

export interface SimWorld extends WorldView {
  /** Number of completed steps; advanced by the simulation. */
  tick: number;
  readonly level: LevelDef;
  readonly content: ContentIndex;
  readonly balance: Balance;
  /** Difficulty and shift conditions, the app's own object: read when needed, never copied. */
  readonly modifiers: Readonly<Modifiers>;
  readonly rng: Rng;
  /** Profile the simulation was created with (do not mutate; see ProgressionService). */
  readonly profile: PlayerProfile;
  readonly events: EventQueue<SimEventMap>;
  readonly services: SimServices;
  /** Module-private per-world storage. */
  readonly state: StateBag;

  readonly player: PlayerState;
  readonly actors: ActorState[];
  readonly lamps: LampState[];
  readonly projectiles: ProjectileState[];
  readonly lightPools: LightPoolState[];
  readonly echoes: EchoState[];
  /** Written by abilities. */
  absorbPreview: AbsorbPreview | null;
  /** Written by perception. */
  detection: DetectionView | null;
  /** Written by the law system. */
  curfew: CurfewView | null;

  /** The last id handed out: it decides the ids still to come. */
  readonly issuedIds: EntityId;
  nextId(): EntityId;
  emit<K extends keyof SimEventMap>(type: K, payload: SimEventMap[K]): void;
  actor(id: EntityId): ActorState | undefined;
  lamp(id: string): LampState | undefined;
  spawnActor(spawn: SpawnDef): ActorState;
  /** Puts a lamp out and emits `lamp:absorbed`. False if it was not lit. Grants no embers itself. */
  snuffLamp(lampId: string, byId: EntityId): boolean;
  /** Relights a lamp, spending one wick, and emits `lamp:relit`. False if lit or out of wicks. */
  relightLamp(lampId: string, byId: EntityId | null): boolean;
  /** Cuts a hung lamp down for good and emits `lamp:cut` and its noise. False without a rope. */
  cutLamp(lampId: string, byId: EntityId): boolean;
  addLightPool(spec: LightPoolSpec): LightPoolState;
  readonly screens: ScreenState[];
  /** Cuts a curtain open for good; emits `screen:torn` and its noise. False if it is not whole cloth. */
  tearScreen(screenId: string, byId: EntityId): boolean;
  /** Footprints of the curtains and lattices still whole: bodies stop at them. */
  solidScreens(): readonly Rect[];
  /** A body or a blade can get from `a` to `b`: no `high` blocker and no whole screen between. */
  canReach(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean;
  /** Emits a `noise` event. */
  makeNoise(pos: Readonly<Vec2>, radius: number, sourceId: EntityId, kind: NoiseKind): void;
  /** False when a `high` blocker lies between the two points. */
  lineOfSight(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean;
}
