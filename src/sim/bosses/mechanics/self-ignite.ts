/**
 * The boss sets itself alight and every other lamp goes out. Enough hits stagger it, its light can
 * then be absorbed for a dark window, after which it catches again.
 */
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { brainKey } from '../state';

export interface IgniteCfg {
  staggerHits: number;
  staggerMs: number;
  windowMs: number;
  lightRadius: number;
}

/** Refreshed every tick, so the frame system never expires it. */
const FLAME_TTL_MS = 1000;

const key = defineStateKey('boss:ignite', () => ({
  mode: 'burning' as 'burning' | 'staggered' | 'dark',
  poolId: null as number | null,
  hitsBefore: 0,
  timerMs: 0,
}));

function douse(ctx: BossContext): void {
  const state = ctx.self.state.get(key);
  const index = ctx.world.lightPools.findIndex((p) => p.id === state.poolId);
  if (index >= 0) ctx.world.lightPools.splice(index, 1);
  state.poolId = null;
  ctx.self.burning = false;
  ctx.self.absorbable = false;
}

function burn(ctx: BossContext, cfg: IgniteCfg): void {
  const state = ctx.self.state.get(key);
  state.mode = 'burning';
  state.hitsBefore = ctx.self.state.get(brainKey).hits;
  ctx.self.burning = true;
  ctx.self.absorbable = false;
  state.poolId ??= ctx.world.addLightPool({
    pos: ctx.self.pos,
    radius: cfg.lightRadius,
    intensity: 1,
    ttlMs: FLAME_TTL_MS,
    source: 'effect',
  }).id;
}

const selfIgnite: BossMechanic<IgniteCfg> = {
  id: 'self-ignite',
  enter(ctx, cfg) {
    for (const lamp of ctx.world.lamps) ctx.world.snuffLamp(lamp.id, ctx.self.id);
    burn(ctx, cfg);
  },
  tick(ctx, cfg) {
    const { self, world, dtMs } = ctx;
    const state = self.state.get(key);
    const pool = world.lightPools.find((p) => p.id === state.poolId);
    if (pool) {
      pool.pos = { x: self.pos.x, z: self.pos.z };
      pool.ttlMs = FLAME_TTL_MS;
    }
    state.timerMs = Math.max(0, state.timerMs - dtMs);
    if (state.mode === 'burning') {
      if (self.state.get(brainKey).hits - state.hitsBefore < cfg.staggerHits) return;
      state.mode = 'staggered';
      state.timerMs = cfg.staggerMs;
      self.absorbable = true;
      world.emit('request:stagger', { targetId: self.id, ms: cfg.staggerMs });
    } else if (state.mode === 'staggered') {
      // Absorbing clears `burning`.
      if (!self.burning) {
        douse(ctx);
        state.mode = 'dark';
        state.timerMs = cfg.windowMs;
      } else if (state.timerMs <= 0) burn(ctx, cfg);
    } else if (state.timerMs <= 0) burn(ctx, cfg);
  },
  exit: douse,
};

export default selfIgnite;
