/** The concrete world: owns all entity state and the few operations several modules share. */
import { EventQueue } from '../../core/eventQueue';
import { clone, type Vec2 } from '../../core/math';
import { createRng, type Rng } from '../../core/rng';
import { StateBag } from '../../core/stateBag';
import type { Balance } from '../contracts/balance';
import type { ContentIndex } from '../contracts/content';
import type { NoiseKind, SimEventMap } from '../contracts/events';
import type { LevelDef, SpawnDef } from '../contracts/level';
import { NO_MODIFIERS, type Modifiers } from '../contracts/modifiers';
import type { PlayerProfile } from '../contracts/profile';
import type { SimServices } from '../contracts/services';
import type { SimulationOptions } from '../contracts/simulation';
import { stageKey, type ShadowStageView } from '../contracts/stage';
import { soundKey, type BellView, type HammerView } from '../contracts/sound';
import { zemheriKey, type ZemheriView } from '../contracts/zemheri';
import type {
  ActorState,
  EchoState,
  LampState,
  LightPoolState,
  PlayerState,
  ProjectileState,
  ScreenState,
} from '../contracts/state';
import { PLAYER_ID, type EntityId, type Rect } from '../contracts/types';
import type { AbsorbPreview, CurfewView, DetectionView, LightFieldView } from '../contracts/view';
import type { LightPoolSpec, SimWorld } from '../contracts/world';
import { hasLineOfSight } from './collision';
import { createActor, createLamp, createPlayer } from './entities';
import { screensBetween } from './screens';

export class World implements SimWorld {
  tick = 0;
  absorbPreview: AbsorbPreview | null = null;
  detection: DetectionView | null = null;
  curfew: CurfewView | null = null;
  readonly level: LevelDef;
  readonly content: ContentIndex;
  readonly balance: Balance;
  readonly modifiers: Readonly<Modifiers>;
  readonly rng: Rng;
  readonly profile: PlayerProfile;
  readonly events = new EventQueue<SimEventMap>();
  readonly state = new StateBag();
  readonly player: PlayerState;
  readonly actors: ActorState[] = [];
  readonly lamps: LampState[] = [];
  readonly projectiles: ProjectileState[] = [];
  readonly lightPools: LightPoolState[] = [];
  readonly echoes: EchoState[] = [];
  readonly screens: ScreenState[];
  private lastId: EntityId = PLAYER_ID;

  constructor(
    options: SimulationOptions,
    readonly services: SimServices,
  ) {
    const { level, content, profile, seed } = options;
    this.level = level;
    this.content = content;
    this.balance = content.balance;
    this.modifiers = options.modifiers ?? NO_MODIFIERS;
    this.profile = structuredClone(profile);
    this.rng = createRng(seed);

    const checkpoint =
      profile.checkpoint?.levelId === level.id
        ? level.checkpoints.find((c) => c.id === profile.checkpoint?.checkpointId)
        : undefined;
    const stats = services.progression.buildStats(content, profile.upgrades);
    this.player = createPlayer(level, checkpoint?.pos ?? level.playerStart.pos, content.balance.player.radius, stats);
    this.player.embers = content.balance.lantern.startEmbers;

    this.screens = (level.screens ?? []).map((s) => ({ ...s, torn: false }));
    for (const spawn of level.spawns) this.spawnActor(spawn);
    for (const entry of level.lamps) {
      const keeper = this.actors.find((a) => a.spawnId === entry.keeper);
      this.lamps.push(createLamp(entry, content.lamps.get(entry.type), keeper?.id ?? null));
    }
    for (const echo of profile.echoes) {
      if (echo.levelId !== level.id) continue;
      this.echoes.push({ id: echo.id, pos: clone(echo.pos), embers: echo.embers, mendCharges: echo.mendCharges });
    }
    services.progression.initPlayer(this);
  }

  get light(): LightFieldView {
    return this.services.light.field;
  }

  get shadowStage(): ShadowStageView | undefined {
    return this.state.get(stageKey).view ?? undefined;
  }

  get hammers(): readonly HammerView[] {
    return this.state.get(soundKey).hammers;
  }

  get bells(): readonly BellView[] {
    return this.state.get(soundKey).bells;
  }

  get zemheri(): ZemheriView {
    return this.state.get(zemheriKey);
  }

  get issuedIds(): EntityId {
    return this.lastId;
  }

  nextId(): EntityId {
    return ++this.lastId;
  }

  emit<K extends keyof SimEventMap>(type: K, payload: SimEventMap[K]): void {
    this.events.emit(type, payload, this.tick);
  }

  actor(id: EntityId): ActorState | undefined {
    return this.actors.find((a) => a.id === id);
  }

  lamp(id: string): LampState | undefined {
    return this.lamps.find((l) => l.id === id);
  }

  spawnActor(spawn: SpawnDef): ActorState {
    const def = this.content.actorDef(spawn.def);
    const actor = createActor(this.level, this.nextId(), spawn, def, this.content.bosses.has(def.id));
    this.actors.push(actor);
    return actor;
  }

  snuffLamp(lampId: string, byId: EntityId): boolean {
    const lamp = this.lamp(lampId);
    if (!lamp?.lit) return false;
    lamp.lit = false;
    lamp.relightProgress = 0;
    this.emit('lamp:absorbed', { lampId, pos: clone(lamp.pos), byId });
    return true;
  }

  relightLamp(lampId: string, byId: EntityId | null): boolean {
    const lamp = this.lamp(lampId);
    if (!lamp || lamp.lit || lamp.wicks <= 0) return false;
    // "Tek Fitil" leaves what was swallowed dark; a boss's own lamps still answer to the fight.
    if (this.modifiers.noRelight && !(byId !== null && this.actor(byId)?.isBoss)) return false;
    lamp.lit = true;
    lamp.wicks -= 1;
    lamp.relightProgress = 0;
    this.emit('lamp:relit', { lampId, pos: clone(lamp.pos), byId });
    return true;
  }

  cutLamp(lampId: string, byId: EntityId): boolean {
    const lamp = this.lamp(lampId);
    if (!lamp?.rope || lamp.cut) return false;
    const wasLit = lamp.lit;
    lamp.lit = false;
    lamp.cut = true;
    lamp.wicks = 0;
    lamp.relightProgress = 0;
    this.emit('lamp:cut', { lampId, pos: clone(lamp.pos), byId, wasLit });
    const quiet = byId === PLAYER_ID ? this.player.stats.ropeNoiseMultiplier : 1;
    this.makeNoise(lamp.pos, this.balance.perception.rope.noiseM * quiet, byId, 'lamp');
    return true;
  }

  tearScreen(screenId: string, byId: EntityId): boolean {
    const screen = this.screens.find((s) => s.id === screenId);
    if (!screen || screen.torn || screen.kind !== 'perde') return false;
    screen.torn = true;
    this.services.nav.openScreen?.(screenId);
    const pos = { x: screen.rect.x + screen.rect.w / 2, z: screen.rect.z + screen.rect.d / 2 };
    this.emit('screen:torn', { screenId, pos, byId });
    return true;
  }

  solidScreens(): readonly Rect[] {
    return this.screens.filter((s) => !s.torn).map((s) => s.rect);
  }

  canReach(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean {
    return this.lineOfSight(a, b) && screensBetween(this.screens, a, b).length === 0;
  }

  addLightPool(spec: LightPoolSpec): LightPoolState {
    const pool: LightPoolState = { ...spec, pos: clone(spec.pos), id: this.nextId(), totalMs: spec.ttlMs };
    this.lightPools.push(pool);
    return pool;
  }

  makeNoise(pos: Readonly<Vec2>, radius: number, sourceId: EntityId, kind: NoiseKind): void {
    this.emit('noise', { pos: clone(pos), radius, sourceId, kind });
  }

  lineOfSight(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean {
    return hasLineOfSight(this.level, a, b);
  }
}
