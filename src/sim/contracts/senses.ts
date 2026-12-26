/**
 * What one enemy currently perceives. Written by `sim/perception`, read by `sim/ai` (and bosses);
 * lives in `actor.state`, so neither feature folder imports the other.
 */
import { defineStateKey } from '../../core/stateBag';
import type { ActorState } from './state';
import type { Awareness, DetectionCause } from './view';
import type { Vec2 } from './types';
import type { SimWorld } from './world';

export interface Senses {
  /** The player is perceived right now (sight or contact). Refreshed at the perception rate. */
  sees: boolean;
  msSinceSeen: number;
  /** Since the last sight or sound; the meter decays after a short delay. */
  msSinceStimulus: number;
  /** Suspicion per second, and the value it may reach, from the last evaluation. */
  rate: number;
  cap: number;
  cause: DetectionCause;
  /** Time in the current awareness state (reset by `setAwareness` and by new stimuli). */
  stateMs: number;
  /** Startle windows used so far, and the length of the current one. */
  startles: number;
  startleMs: number;
  /** Hit during the startle window: this alarm cannot be shouted. */
  muted: boolean;
  /** Latest point worth a look (never the player's position unless seen or heard there). */
  interest: Vec2 | null;
  interestSerial: number;
  /** True while a behaviour is still checking the interest point; keeps the enemy suspicious. */
  investigating: boolean;
  /** Has been on edge before, so it calms down to `uneasy` instead of `unaware`. */
  shaken: boolean;
}

export const sensesKey = defineStateKey('senses', (): Senses => ({
  sees: false,
  msSinceSeen: 1e9,
  msSinceStimulus: 1e9,
  rate: 0,
  cap: 1,
  cause: 'distance',
  stateMs: 0,
  startles: 0,
  startleMs: 0,
  muted: false,
  interest: null,
  interestSerial: 0,
  investigating: false,
  shaken: false,
}));

export function setAwareness(world: SimWorld, actor: ActorState, to: Awareness): void {
  const from = actor.awareness;
  if (from === to) return;
  actor.awareness = to;
  const senses = actor.state.get(sensesKey);
  senses.stateMs = 0;
  if (to === 'searching' || to === 'alerted') senses.shaken = true;
  world.emit('awareness:changed', { actorId: actor.id, from, to });
}

export function setInterest(senses: Senses, pos: Readonly<Vec2>): void {
  senses.interest = { x: pos.x, z: pos.z };
  senses.interestSerial++;
}
