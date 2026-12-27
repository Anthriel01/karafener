/**
 * Simulation events. A module adds its own event without touching this file:
 *
 *   declare module '../contracts/events' {
 *     interface SimEventMap { 'guard:woke': { actorId: EntityId } }
 *   }
 *
 * Payloads must not use the reserved keys `type` and `tick`.
 */
import type { TaggedEvent, EventOf } from '../../core/eventQueue';
import type { Awareness } from './view';
import type { EntityId, Vec2 } from './types';

export type NoiseKind = 'footstep' | 'arrow' | 'dash' | 'combat' | 'shout' | 'lamp' | 'bell';

export interface SimEventMap {
  'lamp:absorbed': { lampId: string; pos: Vec2; byId: EntityId };
  'lamp:relit': { lampId: string; pos: Vec2; byId: EntityId | null };
  /** The rope was cut: the lamp has fallen and stays out. */
  /** `wasLit`: it was burning when it fell, so nobody had yet been sent to it. */
  'lamp:cut': { lampId: string; pos: Vec2; byId: EntityId; wasLit: boolean };
  'screen:torn': { screenId: string; pos: Vec2; byId: EntityId };
  /** A guard registered that a lamp went out. */
  'lamp:noticed': { lampId: string; actorId: EntityId; pos: Vec2 };
  /** `power` is the draw strength 0..1. */
  'arrow:fired': { projectileId: EntityId; defId: string; ownerId: EntityId; pos: Vec2; facing: number; power: number };
  'arrow:landed': { projectileId: EntityId; defId: string; pos: Vec2; hitId: EntityId | null };
  'attack:started': { actorId: EntityId; attackId: string };
  hit: { sourceId: EntityId; targetId: EntityId; attackId: string; damage: number; pos: Vec2; heavy: boolean };
  blocked: { sourceId: EntityId; targetId: EntityId; pos: Vec2 };
  takedown: { sourceId: EntityId; targetId: EntityId; pos: Vec2 };
  /** An enemy or boss died (the player has `player:died`). */
  death: { actorId: EntityId; defId: string; pos: Vec2 };
  'awareness:changed': { actorId: EntityId; from: Awareness; to: Awareness };
  /** `radius` in metres: guards inside start searching. */
  'alarm:shout': { actorId: EntityId; pos: Vec2; radius: number };
  noise: { pos: Vec2; radius: number; sourceId: EntityId; kind: NoiseKind };
  dash: { actorId: EntityId; from: Vec2; to: Vec2 };
  'mend:started': { actorId: EntityId; durationMs: number };
  'mend:done': { actorId: EntityId; healed: number };
  /** Emitted once per stride while moving, also when sneaking (perception decides what is audible). */
  footstep: { actorId: EntityId; pos: Vec2; sneaking: boolean };
  /** A watchman on his round strikes his staff on stone, every fourth step; it stops when he doubts. */
  'staff:strike': { actorId: EntityId; pos: Vec2 };
  /** `sourceId` is the one-time XP claim id, e.g. "lamp:yard:l1". */
  'xp:gained': { amount: number; sourceId: string; total: number };
  'level:up': { level: number; choices: string[] };
  /** `to` is a level id or "end". */
  'room:exit': { exitIndex: number; to: string };
  'echo:claimed': { echoId: string; pos: Vec2; embers: number; mendCharges: number };
  'boss:phase': { actorId: EntityId; phase: number };
  'boss:mechanic': { actorId: EntityId; mechanicId: string; stage: 'start' | 'end' };
  'player:died': { pos: Vec2; byId: EntityId | null; attackId: string | null };
  /** Something was absorbed with Q (lamps also emit `lamp:absorbed`). */
  'ability:absorbed': { kind: 'lamp' | 'pool' | 'echo' | 'actor'; pos: Vec2; emberGain: number };
  /** A burning body's light was taken (the boss). */
  'actor:extinguished': { actorId: EntityId; pos: Vec2 };
  /** A delayed ground hazard is telegraphed, then goes off. */
  'hazard:placed': { actorId: EntityId; attackId: string; pos: Vec2; radius: number; delayMs: number };
  'hazard:ignited': { actorId: EntityId; attackId: string; pos: Vec2; radius: number };
  'armor:broken': { actorId: EntityId; ms: number };
  'checkpoint:reached': { checkpointId: string; pos: Vec2 };
  'secret:found': { secretId: string; pos: Vec2 };

  // ---- requests between sim modules (handled synchronously; outer layers ignore them) ----
  'request:damage': DamageRequest;
  'request:projectile': ProjectileRequest;
  'request:stagger': { targetId: EntityId; ms: number };
  /** While armed, the next dagger hit is multiplied and opens an armour gap. */
  /** `openMs`: the armour is open for this long at once, whether or not a blade comes. */
  'request:exposure': { actorId: EntityId; armed: boolean; multiplier: number; gapMs: number; openMs?: number };
}

export interface DamageRequest {
  sourceId: EntityId;
  targetId: EntityId;
  /** AttackDef id, or a ProjectileDef id for the player's arrow. */
  attackId: string;
  damage: number;
  hitstopMs: number;
  /** `projectile` and `hazard` do not freeze the attacker. */
  kind: 'melee' | 'projectile' | 'hazard';
  /** Where the blow comes from, when that is not where the attacker stands (a bolt in flight). */
  from?: Vec2;
}

export interface ProjectileRequest {
  defId: string;
  ownerId: EntityId;
  attackId: string;
  damage: number;
  hitstopMs: number;
  from: Vec2;
  facing: number;
  /** Draw strength 0..1. */
  power: number;
  /** Stop and land after this distance; default `def.maxRange`. */
  range?: number;
}

export type SimEvent = TaggedEvent<SimEventMap>;
export type SimEventOf<K extends keyof SimEventMap> = EventOf<SimEventMap, K>;
