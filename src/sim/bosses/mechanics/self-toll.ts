/**
 * It rings its own bells. The echo deafens it for a moment and takes its trace with it: the window in
 * which the player may move wherever they like.
 */
import { clone, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import '../../contracts/sound';
import type { ActionState } from '../../contracts/state';
import type { EntityId } from '../../contracts/types';
import { brainKey, earsKey } from '../state';
import { halt } from '../steer';

declare module '../../contracts/events' {
  interface SimEventMap {
    /** Every bell of the room sounds at once. */
    'bell:toll': { actorId: EntityId; pos: Vec2[] };
  }
}

export interface TollCfg {
  attackId: string;
  everyMs: number;
  deafMs: number;
  /** The same as `echo-ears`: after the echo it has lost the player. */
  forgetMs: number;
}

/** The first toll comes soon after the hammer is gone. */
const FIRST_MS = 2000;

const key = defineStateKey('boss:toll', () => ({
  nextMs: null as number | null,
  action: null as ActionState | null,
  rung: false,
}));

function ring(ctx: BossContext, cfg: TollCfg): void {
  const { self, world } = ctx;
  const ears = self.state.get(earsKey);
  ears.deafMs = cfg.deafMs;
  if (ears.heard) ears.heard.atMs = self.state.get(brainKey).clockMs - cfg.forgetMs - 1;
  world.emit('bell:toll', { actorId: self.id, pos: (world.level.bells ?? []).map((b) => clone(b.pos)) });
  world.emit('boss:mechanic', { actorId: self.id, mechanicId: 'self-toll', stage: 'start' });
}

const selfToll: BossMechanic<TollCfg> = {
  id: 'self-toll',
  tick(ctx, cfg) {
    const { self, world, dtMs } = ctx;
    const state = self.state.get(key);
    const brain = self.state.get(brainKey);
    const ears = self.state.get(earsKey);
    state.nextMs ??= brain.clockMs + FIRST_MS;
    if (ears.deafMs > 0) {
      ears.deafMs = Math.max(0, ears.deafMs - dtMs);
      brain.claimed = true;
      halt(ctx);
      if (ears.deafMs <= 1e-6) {
        ears.deafMs = 0;
        world.emit('boss:mechanic', { actorId: self.id, mechanicId: 'self-toll', stage: 'end' });
      }
      return;
    }
    const { action } = self;
    if (action?.id === cfg.attackId) {
      if (state.action !== action) Object.assign(state, { action, rung: false });
      brain.claimed = true;
      halt(ctx);
      if (action.phase === 'active' && !state.rung) {
        state.rung = true;
        ring(ctx, cfg);
      }
      return;
    }
    if (brain.claimed || action || !brain.engaged || brain.clockMs < state.nextMs) return;
    state.nextMs = brain.clockMs + cfg.everyMs;
    brain.claimed = true;
    halt(ctx);
    self.intent.attack = cfg.attackId;
  },
};

export default selfToll;
