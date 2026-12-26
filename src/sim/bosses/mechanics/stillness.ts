/**
 * It freezes and listens: whoever moves is struck where they are. A hammer blow covers a move. When
 * it has lost the player it does this on its own, again and again.
 */
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { isMasked } from '../../contracts/sound';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID, type EntityId } from '../../contracts/types';
import { brainKey, earsKey } from '../state';
import { halt } from '../steer';

declare module '../../contracts/events' {
  interface SimEventMap {
    'listen:struck': { actorId: EntityId; pos: Vec2 };
  }
}

export interface ListenCfg {
  attackId: string;
  /** Time to stop before a move counts. */
  graceMs: number;
  reachM: number;
  everyMs: number;
}

/** Faster than this is a move. */
const STILL = 0.2;

const key = defineStateKey('boss:listen', () => ({
  action: null as ActionState | null,
  moved: false,
  struck: false,
  hits: 0,
  nextMs: 0,
}));

function listen(ctx: BossContext, cfg: ListenCfg, action: ActionState): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const brain = self.state.get(brainKey);
  const { player } = world;
  if (state.action !== action) Object.assign(state, { action, moved: false, struck: false, hits: brain.hits });
  brain.claimed = true;
  halt(ctx);
  if (action.phase === 'windup' && action.elapsedMs >= cfg.graceMs) {
    const moving = Math.hypot(player.velocity.x, player.velocity.z) > STILL && !isMasked(world, player.pos);
    // A blade in its own flesh is never covered.
    if (moving || brain.hits > state.hits) state.moved = true;
  }
  if (action.phase !== 'active' || state.struck || !state.moved) return;
  state.struck = true;
  if (distance(self.pos, player.pos) > cfg.reachM || !world.lineOfSight(self.pos, player.pos)) return;
  self.state.get(earsKey).heard = { ...clone(player.pos), atMs: brain.clockMs };
  const { id: attackId, damage, hitstopMs } = world.content.attacks.get(cfg.attackId);
  world.emit('listen:struck', { actorId: self.id, pos: clone(player.pos) });
  world.emit('request:damage', { sourceId: self.id, targetId: PLAYER_ID, attackId, damage, hitstopMs, kind: 'hazard' });
}

const stillness: BossMechanic<ListenCfg> = {
  id: 'stillness',
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const brain = self.state.get(brainKey);
    const state = self.state.get(key);
    const { action } = self;
    if (action?.id === cfg.attackId) return listen(ctx, cfg, action);
    state.action = null;
    if (!brain.lost) {
      state.nextMs = brain.clockMs;
      return;
    }
    if (brain.claimed || action || brain.clockMs < state.nextMs || !world.player.alive) return;
    state.nextMs = brain.clockMs + cfg.everyMs;
    brain.claimed = true;
    halt(ctx);
    self.intent.attack = cfg.attackId;
  },
};

export default stillness;
