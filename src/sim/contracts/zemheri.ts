/**
 * Long darkness (V1-V3 §4). `sim/zemheri` owns the state; render, audio, UI and bots read it here.
 * The karakoncolos is not an actor: it has no health, cannot be hit, and only light moves it.
 */
import { defineStateKey } from '../../core/stateBag';
import type { Vec2 } from '../../core/math';
import type { EntityId } from './types';

declare module './events' {
  interface SimEventMap {
    /** The breath fogs and sounds draw back (`on`), or the warmth returns. */
    'zemheri:chill': { on: boolean };
    'zemheri:entered': { pos: Vec2; id: EntityId };
    'zemheri:struck': { pos: Vec2 };
    'zemheri:banished': { pos: Vec2 };
  }
}

export interface BeastView {
  /** Also the `byId` of a death by its touch. */
  readonly id: EntityId;
  readonly pos: Readonly<Vec2>;
  readonly prevPos: Readonly<Vec2>;
  readonly facing: number;
  /** It has just heard the player move and is coming. */
  readonly hunting: boolean;
}

export interface ZemheriView {
  /** How long the ground around the player has been dark, ms. */
  readonly darkMs: number;
  readonly stage: 'none' | 'chill' | 'hunting';
  readonly beast: BeastView | null;
}

export type BeastState = { -readonly [K in keyof BeastView]: BeastView[K] } & {
  pos: Vec2;
  prevPos: Vec2;
  target: Vec2 | null;
  /** Since it last heard the player, ms. */
  unheardMs: number;
  touchMs: number;
  path: Vec2[];
  repathMs: number;
};

export const zemheriKey = defineStateKey('zemheri', () => ({
  darkMs: 0,
  stage: 'none' as ZemheriView['stage'],
  beast: null as BeastState | null,
  /** Result of the last (periodic) look around the player. */
  dark: false,
  sampleMs: 0,
}));
