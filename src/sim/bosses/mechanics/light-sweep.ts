/** A beam from the boss's body turns through a wide arc; `high` blockers are the only shelter. */
import { angleDiff, DEG2RAD, facingTo, wrapAngle } from '../../../core/angle';
import { clamp, distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID } from '../../contracts/types';
import { brainKey } from '../state';
import { halt } from '../steer';

export interface SweepCfg {
  attackId: string;
  degrees: number;
}

const key = defineStateKey('boss:sweep', () => ({ action: null as ActionState | null, from: 0, crossed: false }));

function beam(ctx: BossContext, cfg: SweepCfg, facing: number): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const { player } = world;
  const attack = world.content.attacks.get(cfg.attackId);
  if (state.crossed || attack.shape.kind !== 'line') return;
  const d = distance(self.pos, player.pos);
  if (d > attack.shape.length + player.radius) return;
  const half = Math.asin(Math.min(1, (attack.shape.width / 2 + player.radius) / Math.max(d, 1e-6)));
  if (Math.abs(angleDiff(facing, facingTo(self.pos, player.pos))) > half) return;
  if (!world.lineOfSight(self.pos, player.pos)) return;
  // Counted even when stepped through: one beam, one chance to hit.
  state.crossed = true;
  world.emit('request:damage', {
    sourceId: self.id,
    targetId: PLAYER_ID,
    attackId: attack.id,
    damage: attack.damage,
    hitstopMs: attack.hitstopMs,
    kind: 'hazard',
  });
}

const lightSweep: BossMechanic<SweepCfg> = {
  id: 'light-sweep',
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const state = self.state.get(key);
    const { action } = self;
    if (action?.id !== cfg.attackId) return;
    if (state.action !== action) {
      // Starts half the arc before the target, so the whole telegraph is readable.
      const aim = facingTo(self.pos, self.lastKnown ?? world.player.pos);
      state.from = aim - (cfg.degrees * DEG2RAD) / 2;
      state.action = action;
      state.crossed = false;
    }
    self.state.get(brainKey).claimed = true;
    halt(ctx);
    const { windup, active } = action.durations;
    const progress = clamp((action.elapsedMs - windup) / active, 0, 1);
    const facing = wrapAngle(state.from + progress * cfg.degrees * DEG2RAD);
    self.motion.faceOverride = facing;
    self.facing = facing;
    if (action.phase === 'active') beam(ctx, cfg, facing);
  },
};

export default lightSweep;
