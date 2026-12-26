/** Enemy behaviours and boss mechanics: small composable units listed by content definitions. */
import type { BossDef, EnemyDef } from './content';
import type { ActorState } from './state';
import type { SimWorld } from './world';

export interface AiContext {
  readonly world: SimWorld;
  readonly self: ActorState;
  readonly def: EnemyDef;
  /** Step length in ms. */
  readonly dtMs: number;
}

/** One file per behaviour in `sim/ai/behaviours/`, default export. `cfg` comes from BehaviourRef. */
export interface Behaviour<C = unknown> {
  id: string;
  canRun(ctx: AiContext, cfg: C): boolean;
  enter?(ctx: AiContext, cfg: C): void;
  tick(ctx: AiContext, cfg: C): void;
  exit?(ctx: AiContext, cfg: C): void;
}

export interface BossContext extends AiContext {
  readonly def: BossDef;
}

/** One file per mechanic in `sim/bosses/mechanics/`, default export. Active while its phase lists it. */
export interface BossMechanic<C = unknown> {
  id: string;
  enter?(ctx: BossContext, cfg: C): void;
  tick(ctx: BossContext, cfg: C): void;
  exit?(ctx: BossContext, cfg: C): void;
}
