/** Shared body language: turn before walking, follow paths, stop. Behaviours only write intent. */
import { angleDiff, approachAngle, DEG2RAD, facingTo } from '../../core/angle';
import { clone, distance, type Vec2 } from '../../core/math';
import type { AiContext } from '../contracts/behaviour';
import { brainOf, squadKey } from './state';

const ARRIVE_M = 0.3;
const WAYPOINT_M = 0.2;
const GOAL_MOVED_M = 0.5;
const STUCK_MS = 700;

export type MoveResult = 'moving' | 'arrived' | 'unreachable';

export const seconds = (ctx: AiContext): number => ctx.dtMs / 1000;

/** An attack, a stagger or any other action owned by another system holds the body still. */
export function isBusy(ctx: AiContext): boolean {
  const id = ctx.self.action?.id;
  return ctx.self.hitstopMs > 0 || (id !== undefined && id !== 'relight' && id !== 'startle');
}

export function stop(ctx: AiContext): void {
  ctx.self.intent.move = { x: 0, z: 0 };
  ctx.self.intent.face = ctx.self.facing;
}

/** Rotates towards `angle` at the calm or alert rate; true once roughly there. */
export function turnTo(ctx: AiContext, angle: number, alert = false): boolean {
  const ai = ctx.world.balance.perception.ai;
  const own = ctx.def.turnAlertDeg;
  const usual = alert ? ai.turnAlert : ai.turnCalm;
  // A heavy body's limit holds in every mood, not only in a fight.
  const rate = own === undefined ? usual : Math.min(usual, own * DEG2RAD);
  const next = approachAngle(ctx.self.facing, angle, rate * seconds(ctx));
  ctx.self.intent.face = next;
  return Math.abs(angleDiff(next, angle)) < 0.1;
}

export function turnToPoint(ctx: AiContext, point: Readonly<Vec2>, alert = false): boolean {
  if (distance(ctx.self.pos, point) < 0.05) return true;
  return turnTo(ctx, facingTo(ctx.self.pos, point), alert);
}

/** A search for a route, at most `pathsPerTick` per tick across all enemies. Null: no budget left. */
function plan(ctx: AiContext, goal: Readonly<Vec2>): Vec2[] | 'unreachable' | null {
  const { world, self } = ctx;
  const squad = world.state.get(squadKey);
  if (squad.pathTick !== world.tick) {
    squad.pathTick = world.tick;
    squad.pathsUsed = 0;
  }
  if (squad.pathsUsed >= world.balance.perception.ai.pathsPerTick) return null;
  squad.pathsUsed++;
  return world.services.nav.findPath(self.pos, goal, self.radius) ?? 'unreachable';
}

export interface MoveOptions {
  /** Keep looking at this point while walking (circling, backing off). */
  look?: Readonly<Vec2>;
  alert?: boolean;
}

/** Walks towards `goal`. Without `look` the body turns first and only walks once it faces the way. */
export function moveTo(ctx: AiContext, goal: Readonly<Vec2>, speed: number, options: MoveOptions = {}): MoveResult {
  const { self, world } = ctx;
  const ai = world.balance.perception.ai;
  const path = brainOf(self).path;
  path.ageMs += ctx.dtMs;

  const stale = !path.goal || distance(path.goal, goal) > GOAL_MOVED_M;
  const stuck = path.stuckMs > STUCK_MS;
  if (!path.goal || ((stale || stuck) && path.ageMs >= ai.repathMs)) {
    const planned = plan(ctx, goal);
    if (planned === 'unreachable') {
      path.goal = null;
      stop(ctx);
      return 'unreachable';
    }
    if (planned) {
      path.goal = clone(goal);
      path.points = planned;
      path.ageMs = 0;
      path.stuckMs = 0;
    }
  }
  while (path.points.length > 1 && distance(self.pos, path.points[0] as Vec2) < WAYPOINT_M) path.points.shift();
  const next = path.points[0];
  if (!next || isBusy(ctx)) {
    stop(ctx);
    return 'moving';
  }
  const remaining = distance(self.pos, next);
  if (path.points.length === 1 && remaining < ARRIVE_M && path.goal && distance(path.goal, goal) <= GOAL_MOVED_M) {
    stop(ctx);
    if (options.look) turnToPoint(ctx, options.look, options.alert);
    return 'arrived';
  }

  const heading = facingTo(self.pos, next);
  if (options.look) turnToPoint(ctx, options.look, options.alert);
  else turnTo(ctx, heading, options.alert);
  const facingWay = options.look || Math.abs(angleDiff(self.facing, heading)) <= ai.walkFacingDeg * DEG2RAD;
  if (!facingWay || remaining < 1e-3) {
    self.intent.move = { x: 0, z: 0 };
    return 'moving';
  }
  const v = Math.min(speed, remaining / seconds(ctx));
  self.intent.move = { x: ((next.x - self.pos.x) / remaining) * v, z: ((next.z - self.pos.z) / remaining) * v };
  const walked = Math.hypot(self.velocity.x, self.velocity.z);
  path.stuckMs = walked < speed * 0.2 ? path.stuckMs + ctx.dtMs : 0;
  return 'moving';
}

/** Glances left and right around `centre`; `elapsedMs` runs the sweep. */
export function lookAround(ctx: AiContext, centre: number, elapsedMs: number, sweep = 1.4): void {
  const phase = Math.floor(elapsedMs / 700) % 4;
  const offset = phase === 0 ? sweep : phase === 2 ? -sweep : 0;
  turnTo(ctx, centre + offset);
}
