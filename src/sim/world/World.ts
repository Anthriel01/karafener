/** The concrete world: owns all entity state and the few operations several modules share. */
import { EventQueue } from '../../core/eventQueue';
import { clone, type Vec2 } from '../../core/math';
import { createRng, type Rng } from '../../core/rng';
import { StateBag } from '../../core/stateBag';
import type { Balance } from '../contracts/balance';
import type { ContentIndex } from '../contracts/content';
import type { NoiseKind, SimEventMap } from '../contracts/events';
import type { LevelDef, SpawnDef } from '../contracts/level';
import type { PlayerProfile } from '../contracts/profile';
import type { SimServices } from '../contracts/services';
import type { SimulationOptions } from '../contracts/simulation';
import type { ActorState, EchoState, LampState, LightPoolState, PlayerState, ProjectileState } from '../contracts/state';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { AbsorbPreview, DetectionView, LightFieldView } from '../contracts/view';
import type { LightPoolSpec, SimWorld } from '../contracts/world';
import { hasLineOfSight } from './collision';
import { createActor, createLamp, createPlayer } from './entities';

export class World implements SimWorld {
  tick = 0;
  absorbPreview: AbsorbPreview | null = null;
  detection: DetectionView | null = null;
  readonly level: LevelDef;
  readonly content: ContentIndex;
  readonly balance: Balance;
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
  private lastId: EntityId = PLAYER_ID;

  constructor(
    options: SimulationOptions,
    readonly services: SimServices,
  ) {
    const { level, content, profile, seed } = options;
    this.level = level;
    this.content = content;
    this.balance = content.balance;
    this.profile = structuredClone(profile);
    this.rng = createRng(seed);

    const checkpoint =
      profile.checkpoint?.levelId === level.id
        ? level.checkpoints.find((c) => c.id === profile.checkpoint?.checkpointId)
        : undefined;
    const stats = services.progression.buildStats(content, profile.upgrades);
    this.player = createPlayer(level, checkpoint?.pos ?? level.playerStart.pos, content.balance.player.radius, stats);
    this.player.embers = content.balance.lantern.startEmbers;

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
    lamp.lit = true;
    lamp.wicks -= 1;
    lamp.relightProgress = 0;
    this.emit('lamp:relit', { lampId, pos: clone(lamp.pos), byId });
    return true;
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
