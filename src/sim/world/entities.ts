/** Factories for the initial state of entities. */
import { clone, type Vec2 } from '../../core/math';
import { StateBag } from '../../core/stateBag';
import type { BossDef, EnemyDef, LampDef } from '../contracts/content';
import type { LevelDef, SpawnDef } from '../contracts/level';
import type { PlayerStats } from '../contracts/profile';
import type { ActorState, LampState, MotionControl, PlayerState } from '../contracts/state';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import { floorHeightAt } from './collision';

export const idleMotion = (): MotionControl => ({ speedScale: 1, override: null, faceOverride: null });

export function createPlayer(level: LevelDef, pos: Vec2, radius: number, stats: PlayerStats): PlayerState {
  return {
    id: PLAYER_ID,
    pos: clone(pos),
    prevPos: clone(pos),
    height: floorHeightAt(level, pos),
    facing: level.playerStart.facing,
    velocity: { x: 0, z: 0 },
    radius,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    alive: true,
    action: null,
    sneaking: false,
    hitstopMs: 0,
    band: 0,
    aim: clone(pos),
    embers: 0,
    emberCap: stats.emberCap,
    lanternExposed: false,
    stamina: stats.staminaMax,
    staminaMax: stats.staminaMax,
    mendCharges: stats.mendChargesPerRest,
    mendChargesMax: stats.mendChargesPerRest,
    xp: 0,
    xpToNext: 0,
    level: 1,
    drawFraction: 0,
    invulnerableMs: 0,
    upgrades: [],
    pendingUpgradeChoices: [],
    stats,
    bandFloor: 0,
    motion: idleMotion(),
    state: new StateBag(),
  };
}

export function createActor(
  level: LevelDef,
  id: EntityId,
  spawn: SpawnDef,
  def: EnemyDef | BossDef,
  isBoss: boolean,
): ActorState {
  return {
    id,
    spawnId: spawn.id,
    defId: def.id,
    def,
    isBoss,
    pos: clone(spawn.pos),
    prevPos: clone(spawn.pos),
    height: floorHeightAt(level, spawn.pos),
    facing: spawn.facing,
    velocity: { x: 0, z: 0 },
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    alive: true,
    action: null,
    sneaking: false,
    hitstopMs: 0,
    band: 0,
    awareness: 'unaware',
    suspicion: 0,
    lastKnown: null,
    phase: 0,
    intent: { move: { x: 0, z: 0 }, face: null, attack: null },
    patrol: spawn.patrol ?? [],
    motion: idleMotion(),
    state: new StateBag(),
  };
}

export function createLamp(entry: LevelDef['lamps'][number], def: LampDef, keeperId: EntityId | null): LampState {
  return {
    id: entry.id,
    type: entry.type,
    def,
    pos: clone(entry.pos),
    radius: def.radius,
    lit: true,
    wicks: def.wicks,
    maxWicks: def.wicks,
    relightProgress: 0,
    rope: entry.rope ?? false,
    cut: false,
    keeperId,
  };
}
