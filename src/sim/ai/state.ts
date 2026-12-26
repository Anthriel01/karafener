/** The AI module's private memory: per enemy (`brainKey`) and per world (`squadKey`). */
import { clone, type Vec2 } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { ActorState } from '../contracts/state';
import type { EntityId } from '../contracts/types';

export interface LampJob {
  lampId: string;
  /** `relight` does the work; `watch` comes along and looks around. */
  kind: 'relight' | 'watch';
}

export interface PathState {
  goal: Vec2 | null;
  points: Vec2[];
  ageMs: number;
  stuckMs: number;
}

export interface Brain {
  behaviour: string | null;
  /** Where this enemy was spawned, and how it stood there. */
  post: Vec2 | null;
  postFacing: number;
  path: PathState;
  /** Tick from which the next attack may be requested. */
  attackReadyTick: number;
  /** An own attack was running last tick. */
  striking: boolean;
}

export const brainKey = defineStateKey('ai:brain', (): Brain => ({
  behaviour: null,
  post: null,
  postFacing: 0,
  path: { goal: null, points: [], ageMs: 0, stuckMs: 0 },
  attackReadyTick: 0,
  striking: false,
}));

export function brainOf(actor: ActorState): Brain {
  const brain = actor.state.get(brainKey);
  if (!brain.post) {
    brain.post = clone(actor.pos);
    brain.postFacing = actor.facing;
  }
  return brain;
}

export interface Squad {
  /** Ticks of the player's recent lamp snuffs (the alarm ladder). */
  snuffs: number[];
  jobs: Map<EntityId, LampJob[]>;
  /** Attack tokens, and until when a former holder may not take one again. */
  tokens: Set<EntityId>;
  restUntil: Map<EntityId, number>;
  foundBodies: Set<EntityId>;
  /** The alarm ladder has already called someone in. */
  summoned: boolean;
  /** Path searches done in `pathTick`. */
  pathTick: number;
  pathsUsed: number;
}

export const squadKey = defineStateKey('ai:squad', (): Squad => ({
  snuffs: [],
  jobs: new Map(),
  tokens: new Set(),
  restUntil: new Map(),
  foundBodies: new Set(),
  summoned: false,
  pathTick: -1,
  pathsUsed: 0,
}));
