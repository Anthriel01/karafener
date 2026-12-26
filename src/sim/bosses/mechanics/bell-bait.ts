/**
 * A ringing bell is louder than any thief: it rushes over and brings its mallet down on it. The bell
 * cracks, and its own din leaves it dazed and open.
 */
import { facingTo } from '../../../core/angle';
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import '../../contracts/sound';
import type { ActionState } from '../../contracts/state';
import { brainKey, earsKey } from '../state';
import { halt, walkTo } from '../steer';

export interface BaitCfg {
  attackId: string;
  windowMs: number;
  multiplier: number;
  crackMs: number;
  rushSpeed: number;
  reachM: number;
  lureMs: number;
}

/** "İnce İş" keeps it dazed this much longer. */
const FINE_WORK_MS = 500;

const key = defineStateKey('boss:bait', () => ({
  lure: null as { bellId: string; x: number; z: number; ageMs: number } | null,
  striking: null as ActionState | null,
  struck: false,
  windowMs: 0,
}));

function expose(ctx: BossContext, cfg: BaitCfg, armed: boolean, ms: number): void {
  ctx.world.emit('request:exposure', {
    actorId: ctx.self.id,
    armed,
    multiplier: cfg.multiplier,
    gapMs: 0,
    openMs: ms,
  });
}

function open(ctx: BossContext, cfg: BaitCfg, bellId: string): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const fine = world.player.stats.traits.includes('ince-is') ? FINE_WORK_MS : 0;
  state.windowMs = cfg.windowMs + fine;
  state.lure = null;
  state.striking = null;
  self.state.get(earsKey).rung = null;
  world.emit('request:bell-crack', { bellId, ms: cfg.crackMs });
  world.emit('request:stagger', { targetId: self.id, ms: state.windowMs });
  expose(ctx, cfg, true, state.windowMs);
  world.emit('boss:mechanic', { actorId: self.id, mechanicId: 'bell-bait', stage: 'start' });
}

function close(ctx: BossContext, cfg: BaitCfg): void {
  ctx.self.state.get(key).windowMs = 0;
  expose(ctx, cfg, false, 0);
  ctx.world.emit('boss:mechanic', { actorId: ctx.self.id, mechanicId: 'bell-bait', stage: 'end' });
}

/** The mallet is in the air or coming down. */
function swing(ctx: BossContext, cfg: BaitCfg, lure: { bellId: string } & Vec2): void {
  const { self } = ctx;
  const state = self.state.get(key);
  halt(ctx, lure);
  self.motion.faceOverride = facingTo(self.pos, lure);
  self.facing = self.motion.faceOverride;
  if (self.action?.phase !== 'active' || state.struck) return;
  state.struck = true;
  if (distance(self.pos, lure) <= cfg.reachM + 0.6) open(ctx, cfg, lure.bellId);
}

const bellBait: BossMechanic<BaitCfg> = {
  id: 'bell-bait',
  tick(ctx, cfg) {
    const { self, world, dtMs } = ctx;
    const state = self.state.get(key);
    const ears = self.state.get(earsKey);
    if (state.windowMs > 0) {
      state.windowMs -= dtMs;
      // Dazed: it takes up no new ringing until it has its head back.
      ears.rung = null;
      if (state.windowMs <= 1e-6) close(ctx, cfg);
      return;
    }
    if (ears.rung) {
      state.lure = { ...ears.rung, ageMs: 0 };
      ears.rung = null;
    }
    const { lure } = state;
    if (!lure) return;
    const claim = () => (self.state.get(brainKey).claimed = true);
    if (state.striking) {
      if (self.action === state.striking) {
        claim();
        return swing(ctx, cfg, lure);
      }
      // The swing was cut short, or never reached the bell.
      state.striking = null;
    }
    if (self.action?.id === cfg.attackId) {
      state.striking = self.action;
      state.struck = false;
      claim();
      return swing(ctx, cfg, lure);
    }
    lure.ageMs += dtMs;
    if (lure.ageMs > cfg.lureMs || !world.player.alive) {
      state.lure = null;
      return;
    }
    claim();
    if (self.action || !walkTo(ctx, lure, cfg.reachM, cfg.rushSpeed)) return;
    self.intent.attack = cfg.attackId;
  },
  exit(ctx, cfg) {
    if (ctx.self.state.get(key).windowMs > 0) close(ctx, cfg);
  },
};

export default bellBait;
