/**
 * A ring of sound that widens from where the mallet fell. It cannot be outrun; a shadow step passes
 * through it. `high` blockers stop it.
 */
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID, type EntityId } from '../../contracts/types';
import { brainKey } from '../state';
import { halt } from '../steer';

declare module '../../contracts/events' {
  interface SimEventMap {
    'wave:started': { actorId: EntityId; pos: Vec2; speed: number; radius: number };
  }
}

export interface WaveCfg {
  attackId: string;
  rings: number;
  gapMs: number;
  speed: number;
  radius: number;
}

const key = defineStateKey('boss:wave', () => ({
  cast: null as ActionState | null,
  rings: [] as { pos: Vec2; waitMs: number; radius: number; crossed: boolean; started: boolean }[],
}));

function spread(ctx: BossContext, cfg: WaveCfg): void {
  const { self, world, dtMs } = ctx;
  const state = self.state.get(key);
  const { player } = world;
  const attack = world.content.attacks.get(cfg.attackId);
  for (const ring of state.rings) {
    if (ring.waitMs > 1e-6) {
      ring.waitMs -= dtMs;
      continue;
    }
    if (!ring.started) {
      ring.started = true;
      world.emit('wave:started', { actorId: self.id, pos: clone(ring.pos), speed: cfg.speed, radius: cfg.radius });
    }
    ring.radius += (cfg.speed * dtMs) / 1000;
    const away = distance(ring.pos, player.pos);
    if (ring.crossed || away - player.radius > ring.radius || away > cfg.radius) continue;
    // One front, one chance: a step that is untouchable when it arrives has passed it.
    ring.crossed = true;
    if (!world.lineOfSight(ring.pos, player.pos)) continue;
    const { id: attackId, damage, hitstopMs } = attack;
    world.emit('request:damage', { sourceId: self.id, targetId: PLAYER_ID, attackId, damage, hitstopMs, kind: 'hazard' });
  }
  state.rings = state.rings.filter((ring) => ring.radius < cfg.radius);
}

const shockwave: BossMechanic<WaveCfg> = {
  id: 'shockwave',
  tick(ctx, cfg) {
    const { self } = ctx;
    const state = self.state.get(key);
    const { action } = self;
    if (action?.id === cfg.attackId) {
      self.state.get(brainKey).claimed = true;
      halt(ctx);
      if (action.phase !== 'windup' && state.cast !== action) {
        state.cast = action;
        for (let i = 0; i < cfg.rings; i++) {
          state.rings.push({ pos: clone(self.pos), waitMs: i * cfg.gapMs, radius: 0, crossed: false, started: false });
        }
      }
    }
    spread(ctx, cfg);
  },
  exit(ctx) {
    if (!ctx.self.alive) ctx.self.state.get(key).rings = [];
  },
};

export default shockwave;
