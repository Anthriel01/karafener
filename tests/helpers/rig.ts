/**
 * A tiny world for the action modules: real combat/abilities/projectiles/progression/boss systems,
 * with a hand-painted light grid instead of light, AI and perception.
 */
import type { Rect, Vec2 } from '../../src/core/math';
import { Registry } from '../../src/core/registry';
import { content as realContent } from '../../src/content';
import { createAbilitySystem } from '../../src/sim/abilities';
import { createBossSystem } from '../../src/sim/bosses';
import { createCombatSystem } from '../../src/sim/combat';
import type { ContentIndex, EnemyDef } from '../../src/sim/contracts/content';
import type { SimEvent, SimEventMap } from '../../src/sim/contracts/events';
import { emptyCommand, type PlayerCommand } from '../../src/sim/contracts/input';
import type { LevelDef } from '../../src/sim/contracts/level';
import type { PlayerProfile } from '../../src/sim/contracts/profile';
import type { ActorState } from '../../src/sim/contracts/state';
import type { System } from '../../src/sim/contracts/system';
import { TICK_MS, type LightBand } from '../../src/sim/contracts/types';
import { createFrameSystem } from '../../src/sim/frame';
import { LightField } from '../../src/sim/light/LightField';
import { createMovementSystem } from '../../src/sim/movement';
import { createProfile, createProgressionService, createProgressionSystem } from '../../src/sim/progression';
import { createProjectileSystem } from '../../src/sim/projectiles';
import { hashWorld } from '../../src/sim/world/hash';
import { World } from '../../src/sim/world/World';

export const dummy: EnemyDef = {
  id: 'dummy',
  hp: 60,
  radius: 0.4,
  speeds: { patrol: 1, investigate: 2, chase: 3 },
  vision: { focusDeg: 60, focusRange: 11, peripheralDeg: 150, peripheralRange: 5 },
  attacks: ['guard-strike', 'crossbow-shot'],
  behaviours: [{ id: 'idle' }],
  animset: 'guard',
  model: 'guard',
  blocksFrontWhenLit: true,
  xp: 40,
};

export interface RigOptions {
  level?: Partial<LevelDef>;
  profile?: Partial<PlayerProfile>;
  seed?: number;
  /** Feature systems a test needs on top (sound, zemheri); they run after the projectiles. */
  extra?: System[];
}

export const PLAYER_START: Vec2 = { x: 10, z: 10 };

export function fixtureLevel(patch: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'fixture',
    name: 'Fixture',
    size: { w: 30, d: 30 },
    theme: 'customs',
    floors: [],
    blockers: [],
    props: [],
    lamps: [],
    spawns: [],
    playerStart: { pos: PLAYER_START, facing: 0 },
    exits: [],
    checkpoints: [],
    ...patch,
  };
}

/** A guard one metre in front of the player (+z), facing them. */
export const guardAhead = (dz = 1, id = 'g1', def = 'dummy') => ({
  id,
  def,
  pos: { x: PLAYER_START.x, z: PLAYER_START.z + dz },
  facing: Math.PI,
});

const BAND_VALUE = [0, 0.3, 1] as const;

export function createRig(options: RigOptions = {}) {
  const level = fixtureLevel(options.level);
  const enemies = new Registry<EnemyDef>('enemy');
  for (const def of realContent.enemies.all()) enemies.register(def);
  enemies.register(dummy);
  const content: ContentIndex = {
    ...realContent,
    enemies,
    actorDef: (id) => (enemies.has(id) ? enemies.get(id) : realContent.bosses.get(id)),
  };
  const field = new LightField(level.size, content.balance.light);
  const world = new World(
    { level, content, seed: options.seed ?? 1, profile: { ...createProfile(), ...options.profile } },
    {
      light: { field, refresh: () => {}, footprint: () => [1, 2, 3] },
      nav: { findPath: (_from, to) => [{ x: to.x, z: to.z }] },
      alert: { lampResponders: () => ({ actorIds: [], step: 1 }) },
      progression: createProgressionService(),
    },
  );

  const paint: System = {
    id: 'light',
    update() {
      const player = world.player;
      player.lanternExposed = player.embers >= player.stats.lanternRevealThreshold;
      player.band = Math.max(field.bandAt(player.pos), player.bandFloor, player.lanternExposed ? 1 : 0) as LightBand;
      for (const actor of world.actors) actor.band = field.bandAt(actor.pos);
    },
  };
  const systems = [
    createFrameSystem(),
    createAbilitySystem(),
    createBossSystem(),
    createCombatSystem(),
    createMovementSystem(),
    createProjectileSystem(),
    ...(options.extra ?? []),
    paint,
    createProgressionSystem(),
  ];
  for (const system of systems) system.init?.(world);
  const events: SimEvent[] = [];
  const aim = { x: PLAYER_START.x, z: PLAYER_START.z + 5 };

  const step = (patch: Partial<PlayerCommand> = {}) => {
    const cmd = { ...emptyCommand(), aim, ...patch };
    for (const system of systems) system.update(world, cmd, TICK_MS);
    world.tick++;
    events.push(...world.events.drain());
  };

  const rig = {
    world,
    events,
    player: world.player,
    step,
    /** `ticks` steps with the same held keys. */
    run(ticks: number, patch: Partial<PlayerCommand> = {}) {
      for (let i = 0; i < ticks; i++) step(patch);
    },
    /** One press on the first tick, then `ticks - 1` idle ticks. */
    press(key: 'attack' | 'dash' | 'interact' | 'cancel', ticks = 1, patch: Partial<PlayerCommand> = {}) {
      step({ ...patch, [key]: true });
      rig.run(ticks - 1, patch);
    },
    /** Paints the whole grid, or one rectangle of it, and applies it to everyone at once. */
    light(band: LightBand, rect: Rect = { x: 0, z: 0, ...level.size }) {
      const size = field.cellSize;
      for (let z = 0; z < field.height; z++) {
        for (let x = 0; x < field.width; x++) {
          const cx = (x + 0.5) * size;
          const cz = (z + 0.5) * size;
          if (cx < rect.x || cx > rect.x + rect.w || cz < rect.z || cz > rect.z + rect.d) continue;
          field.intensity[z * field.width + x] = BAND_VALUE[band];
        }
      }
      world.player.band = field.bandAt(world.player.pos);
      for (const actor of world.actors) actor.band = field.bandAt(actor.pos);
    },
    actor(index = 0): ActorState {
      return world.actors[index] as ActorState;
    },
    of<K extends keyof SimEventMap>(type: K) {
      return events.filter((e) => e.type === type) as unknown as (SimEventMap[K] & { tick: number })[];
    },
    hash: () => hashWorld(world),
  };
  return rig;
}

export type Rig = ReturnType<typeof createRig>;

/** Ticks covering `ms`. */
export const ticks = (ms: number): number => Math.ceil((ms - 1e-6) / TICK_MS);
