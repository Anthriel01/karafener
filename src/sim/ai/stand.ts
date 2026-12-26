/** Where to stand to work on a lamp. */
import type { Vec2 } from '../../core/math';
import type { AiContext } from '../contracts/behaviour';
import type { LampState } from '../contracts/state';

/**
 * A place `reach` metres from the lamp with a clear line to it, the side nearest to `from` first, so a
 * lamp on a wall is never tended from behind the wall.
 */
export function standPoint(ctx: AiContext, lamp: LampState, from: number, reach: number): Vec2 {
  const at = (turn: number): Vec2 => ({
    x: lamp.pos.x + Math.sin(from + turn) * reach,
    z: lamp.pos.z + Math.cos(from + turn) * reach,
  });
  const margin = ctx.self.radius;
  const { w, d } = ctx.world.level.size;
  for (const step of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const p = at((step * Math.PI) / 4);
    if (p.x < margin || p.z < margin || p.x > w - margin || p.z > d - margin) continue;
    // Start the sight test just off the lamp, which may sit flush against a wall face.
    const start = { x: lamp.pos.x + (p.x - lamp.pos.x) * 0.1, z: lamp.pos.z + (p.z - lamp.pos.z) * 0.1 };
    if (ctx.world.canReach(start, p)) return p;
  }
  return at(0);
}
