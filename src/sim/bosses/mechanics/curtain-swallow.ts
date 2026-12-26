/**
 * The cloth on its side billows, then takes that whole side. The one answer is to be across. It is
 * only chosen with a way across at hand.
 */
import { clone, distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID } from '../../contracts/types';
import { curtainOf } from '../curtain';
import { brainKey } from '../state';

export interface SwallowCfg {
  attackId: string;
  reachM: number;
  cooldownMs: number;
}

const key = defineStateKey('boss:swallow', () => ({
  action: null as ActionState | null,
  side: 0,
  struck: false,
  readyMs: 0,
}));

function choose(ctx: BossContext, cfg: SwallowCfg): void {
  const { self, world } = ctx;
  const brain = self.state.get(brainKey);
  const curtain = curtainOf(world);
  const { player } = world;
  if (!curtain || !brain.engaged || brain.claimed || self.action || !player.alive) return;
  if (brain.clockMs < Math.max(self.state.get(key).readyMs, brain.nextAttackMs)) return;
  if (curtain.side(player.pos) !== curtain.side(self.pos)) return;
  if (!curtain.ways().some((way) => distance(way, player.pos) <= cfg.reachM)) return;
  brain.claimed = true;
  self.intent.attack = cfg.attackId;
}

function resolve(ctx: BossContext, cfg: SwallowCfg): void {
  const { self, world } = ctx;
  const { action } = self;
  if (action?.id !== cfg.attackId) return;
  const curtain = curtainOf(world);
  if (!curtain) return;
  const state = self.state.get(key);
  if (state.action !== action) {
    state.action = action;
    state.side = curtain.side(self.pos);
    state.struck = false;
    state.readyMs = self.state.get(brainKey).clockMs + cfg.cooldownMs;
    const { side } = state;
    world.emit('curtain:ripple', { actorId: self.id, pos: clone(self.pos), side, inMs: action.durations.windup });
  }
  const { player } = world;
  if (action.phase !== 'active' || state.struck || curtain.side(player.pos) !== state.side) return;
  state.struck = true;
  const { id: attackId, damage, hitstopMs } = world.content.attacks.get(cfg.attackId);
  world.emit('request:damage', { sourceId: self.id, targetId: PLAYER_ID, attackId, damage, hitstopMs, kind: 'hazard' });
}

const curtainSwallow: BossMechanic<SwallowCfg> = {
  id: 'curtain-swallow',
  tick(ctx, cfg) {
    choose(ctx, cfg);
    resolve(ctx, cfg);
  },
};

export default curtainSwallow;
