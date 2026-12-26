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

export type NoiseKind = 'footstep' | 'arrow' | 'dash' | 'combat' | 'shout' | 'lamp';

export interface SimEventMap {
  'lamp:absorbed': { lampId: string; pos: Vec2; byId: EntityId };
  'lamp:relit': { lampId: string; pos: Vec2; byId: EntityId | null };
  /** A guard registered that a lamp went out. */
  'lamp:noticed': { lampId: string; actorId: EntityId; pos: Vec2 };
  /** `power` is the draw strength 0..1. */
  'arrow:fired': { projectileId: EntityId; ownerId: EntityId; pos: Vec2; facing: number; power: number };
  'arrow:landed': { projectileId: EntityId; pos: Vec2; hitId: EntityId | null };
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
  /** `sourceId` is the one-time XP claim id, e.g. "lamp:yard:l1". */
  'xp:gained': { amount: number; sourceId: string; total: number };
  'level:up': { level: number; choices: string[] };
  /** `to` is a level id or "end". */
  'room:exit': { exitIndex: number; to: string };
  'echo:claimed': { echoId: string; pos: Vec2; embers: number; mendCharges: number };
  'boss:phase': { actorId: EntityId; phase: number };
  'boss:mechanic': { actorId: EntityId; mechanicId: string; stage: 'start' | 'end' };
  'player:died': { pos: Vec2; byId: EntityId | null; attackId: string | null };
}

export type SimEvent = TaggedEvent<SimEventMap>;
export type SimEventOf<K extends keyof SimEventMap> = EventOf<SimEventMap, K>;
