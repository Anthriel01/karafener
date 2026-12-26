/** Combat's private memory of one body. Lives in `body.state`. */
import { defineStateKey } from '../../core/stateBag';
import type { AttackDef } from '../contracts/content';
import type { ActionState } from '../contracts/state';
import type { EntityId } from '../contracts/types';

export interface Swing {
  def: AttackDef;
  /** The action this swing drives; when the body's action is replaced, the swing is over. */
  action: ActionState;
  facing: number;
  /** Targets already touched: one hit each. */
  hit: Set<EntityId>;
  damage: number;
  /** Active phase has begun (projectile launched, takedown contact). */
  released: boolean;
  /** Position in the dagger combo, or -1. */
  comboIndex: number;
}

export interface CombatState {
  swing: Swing | null;
  /** Hurt, stagger or block currently playing. */
  reaction: ActionState | null;
  clockMs: number;
  readyAtMs: Map<string, number>;
  /** Actors: frontal hits already blocked during this alarm. */
  blocksUsed: number;
  /** Armed by a boss mechanic: the next dagger is multiplied and opens an armour gap. */
  exposure: { multiplier: number; gapMs: number } | null;
  armorGapMs: number;
  /** Player: remembered attack press, next combo step and how long it stays open. */
  bufferMs: number;
  comboNext: number;
  chainMs: number;
  darkBiteCooldownMs: number;
}

export const combatKey = defineStateKey('combat', (): CombatState => ({
  swing: null,
  reaction: null,
  clockMs: 0,
  readyAtMs: new Map(),
  blocksUsed: 0,
  exposure: null,
  armorGapMs: 0,
  bufferMs: 0,
  comboNext: 0,
  chainMs: 0,
  darkBiteCooldownMs: 0,
}));
