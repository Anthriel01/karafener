/** A straight rush at the last thing it heard, as it was when it lowered its head. */
import { facingTo } from '../../../core/angle';
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID, type EntityId } from '../../contracts/types';
import { brainKey } from '../state';
import { halt } from '../steer';

declare module '../../contracts/events' {
  interface SimEventMap {
    'charge:aimed': { actorId: EntityId; from: Vec2; to: Vec2 };
  }
}

export interface ChargeCfg {
  attackId: string;
  metres: number;
}

const key = defineStateKey('boss:charge', () => ({
  action: null as ActionState | null,
  velocity: { x: 0, z: 0 },
  facing: 0,
  struck: false,
}));

function aim(ctx: BossContext, cfg: ChargeCfg, action: ActionState): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const target = self.lastKnown ?? world.player.pos;
  const away = distance(self.pos, target);
  const length = Math.min(cfg.metres, away);
  const dir = away > 1e-6 ? { x: (target.x - self.pos.x) / away, z: (target.z - self.pos.z) / away } : { x: 0, z: 1 };
  const speed = (length * 1000) / action.durations.active;
  state.action = action;
  state.velocity = { x: dir.x * speed, z: dir.z * speed };
  state.facing = facingTo(self.pos, target);
  state.struck = false;
  const to = { x: self.pos.x + dir.x * length, z: self.pos.z + dir.z * length };
  world.emit('charge:aimed', { actorId: self.id, from: clone(self.pos), to });
}

const charge: BossMechanic<ChargeCfg> = {
  id: 'charge',
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const { action } = self;
    if (action?.id !== cfg.attackId) return;
    const state = self.state.get(key);
    if (state.action !== action) aim(ctx, cfg, action);
    self.state.get(brainKey).claimed = true;
    halt(ctx);
    self.motion.faceOverride = state.facing;
    self.facing = state.facing;
    if (action.phase !== 'active') return;
    self.motion.override = { ...state.velocity };
    const { player } = world;
    if (state.struck || distance(self.pos, player.pos) > self.radius + player.radius) return;
    state.struck = true;
    const { id: attackId, damage, hitstopMs } = world.content.attacks.get(cfg.attackId);
    world.emit('request:damage', { sourceId: self.id, targetId: PLAYER_ID, attackId, damage, hitstopMs, kind: 'hazard' });
  },
};

export default charge;
