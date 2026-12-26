/** Walking and facing for the boss: path to a point, stop when close enough. */
import { facingTo } from '../../core/angle';
import { distance, normalize, scale, type Vec2 } from '../../core/math';
import type { AiContext } from '../contracts/behaviour';
import { brainKey } from './state';

const REPATH_MS = 300;
const WAYPOINT_M = 0.3;
/** A goal that jumps further than this is a new errand. */
const REGOAL_M = 0.5;

export function halt(ctx: AiContext, towards?: Readonly<Vec2>): void {
  ctx.self.intent.move = { x: 0, z: 0 };
  ctx.self.intent.face = towards ? facingTo(ctx.self.pos, towards) : null;
}

/** True once within `reach` of the goal. */
export function walkTo(ctx: AiContext, goal: Readonly<Vec2>, reach: number, speed: number): boolean {
  const { self, world, dtMs } = ctx;
  if (distance(self.pos, goal) <= reach) {
    halt(ctx, goal);
    return true;
  }
  const { path } = self.state.get(brainKey);
  path.repathMs -= dtMs;
  const moved = !path.goal || distance(path.goal, goal) > REGOAL_M;
  if (moved || path.repathMs <= 0 || path.points.length === 0) {
    path.goal = { x: goal.x, z: goal.z };
    path.points = world.services.nav.findPath(self.pos, goal, self.radius) ?? [{ x: goal.x, z: goal.z }];
    path.repathMs = REPATH_MS;
  }
  while (path.points.length > 1 && distance(self.pos, path.points[0] as Vec2) <= WAYPOINT_M) path.points.shift();
  const next = (path.points[0] ?? goal) as Vec2;
  self.intent.move = scale(normalize({ x: next.x - self.pos.x, z: next.z - self.pos.z }), speed);
  self.intent.face = null;
  return false;
}
