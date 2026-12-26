/**
 * Unseen in the dark for long enough, the boss loses the player: it walks to the trace and swings
 * blind. The first dagger that finds it meanwhile hits harder and opens its armour.
 */
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { brainKey } from '../state';
import { walkTo } from '../steer';

export interface FlailCfg {
  attackId: string;
  loseSightMs: number;
  firstDaggerMultiplier: number;
  armorBreakMs: number;
  reachM: number;
  /** Still lost this long after a swing, it swings again. */
  repeatMs: number;
}

const key = defineStateKey('boss:flail', () => ({ unseenMs: 0, swung: false, againMs: 0 }));

function expose(ctx: BossContext, cfg: FlailCfg, armed: boolean): void {
  ctx.world.emit('request:exposure', {
    actorId: ctx.self.id,
    armed,
    multiplier: cfg.firstDaggerMultiplier,
    gapMs: cfg.armorBreakMs,
  });
}

function reacquire(ctx: BossContext, cfg: FlailCfg): void {
  const brain = ctx.self.state.get(brainKey);
  if (!brain.lost) return;
  brain.lost = false;
  expose(ctx, cfg, false);
  ctx.world.emit('boss:mechanic', { actorId: ctx.self.id, mechanicId: 'lose-sight-flail', stage: 'end' });
}

const flail: BossMechanic<FlailCfg> = {
  id: 'lose-sight-flail',
  tick(ctx, cfg) {
    const { self, world, def, dtMs } = ctx;
    const brain = self.state.get(brainKey);
    const state = self.state.get(key);
    const { sees, msSinceSeen } = self.state.get(sensesKey);
    // A blow tells it where you are (it resets `msSinceSeen`): nobody is lost while stabbing it.
    state.unseenMs = !sees && world.player.band === 0 ? Math.min(state.unseenMs + dtMs, msSinceSeen) : 0;
    if (sees || msSinceSeen < cfg.loseSightMs) return reacquire(ctx, cfg);

    if (!brain.lost) {
      if (!brain.engaged || state.unseenMs < cfg.loseSightMs - 1e-6) return;
      brain.lost = true;
      state.swung = false;
      expose(ctx, cfg, true);
      world.emit('boss:mechanic', { actorId: self.id, mechanicId: 'lose-sight-flail', stage: 'start' });
    }
    if (self.action?.id === cfg.attackId) {
      state.swung = true;
      state.againMs = cfg.repeatMs;
      brain.claimed = true;
      return;
    }
    if (state.swung) {
      state.againMs -= dtMs;
      if (state.againMs <= 0) state.swung = false;
      return;
    }
    if (brain.claimed || self.action || !self.lastKnown) return;
    brain.claimed = true;
    if (walkTo(ctx, self.lastKnown, cfg.reachM, def.speeds.investigate)) self.intent.attack = cfg.attackId;
  },
  exit: reacquire,
};

export default flail;
