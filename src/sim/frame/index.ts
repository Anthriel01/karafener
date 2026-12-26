/** Runs first every tick: interpolation snapshots, per-tick resets and generic timers. */
import { clone } from '../../core/math';
import type { System } from '../contracts/system';

const countdown = (value: number, dtMs: number): number => Math.max(0, value - dtMs);

export function createFrameSystem(): System {
  return {
    id: 'frame',
    update(world, _cmd, dtMs) {
      for (const body of [world.player, ...world.actors]) {
        body.prevPos = clone(body.pos);
        body.hitstopMs = countdown(body.hitstopMs, dtMs);
        body.motion.speedScale = 1;
        body.motion.override = null;
        body.motion.faceOverride = null;
      }
      world.player.invulnerableMs = countdown(world.player.invulnerableMs, dtMs);
      world.player.bandFloor = 0;
      for (const projectile of world.projectiles) projectile.prevPos = clone(projectile.pos);
      for (let i = world.lightPools.length - 1; i >= 0; i--) {
        const pool = world.lightPools[i];
        if (!pool) continue;
        pool.ttlMs = countdown(pool.ttlMs, dtMs);
        if (pool.ttlMs <= 0) world.lightPools.splice(i, 1);
      }
    },
  };
}
