/** Scan around the trace: the last known spot first, then a few places near it. Never the player. */
import { facingTo, TAU } from '../../../core/angle';
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { lookAround, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:search', () => ({
  origin: null as Vec2 | null,
  points: [] as Vec2[],
  index: 0,
  hesitateMs: 0,
  lookMs: 0,
  facing: 0,
}));

const MOVED_M = 1;

function start(ctx: AiContext, origin: Readonly<Vec2>): void {
  const { world, def } = ctx;
  const ai = world.balance.perception.ai;
  const state = ctx.self.state.get(key);
  const points: Vec2[] = [{ x: origin.x, z: origin.z }];
  const turn = world.rng.next() * TAU;
  for (let i = 0; i < ai.searchPoints; i++) {
    const angle = turn + (i * TAU) / ai.searchPoints;
    const reach = world.rng.range(ai.searchRadius * 0.5, ai.searchRadius);
    const p = {
      x: Math.max(def.radius, Math.min(world.level.size.w - def.radius, origin.x + Math.sin(angle) * reach)),
      z: Math.max(def.radius, Math.min(world.level.size.d - def.radius, origin.z + Math.cos(angle) * reach)),
    };
    // Points behind a wall would read as knowing what is there.
    if (world.lineOfSight(origin, p)) points.push(p);
  }
  state.origin = { x: origin.x, z: origin.z };
  state.points = points;
  state.index = 0;
  state.hesitateMs = 0;
  state.lookMs = 0;
}

const search: Behaviour = {
  id: 'search',
  canRun: (ctx) => ctx.self.awareness === 'searching',
  enter(ctx) {
    start(ctx, ctx.self.lastKnown ?? ctx.self.pos);
  },
  tick(ctx) {
    const { self, world } = ctx;
    const state = self.state.get(key);
    const ai = world.balance.perception.ai;
    const trace = self.lastKnown;
    if (trace && state.origin && distance(trace, state.origin) > MOVED_M) start(ctx, trace);
    // A glimpse: stop and stare while the meter decides.
    if (trace && self.state.get(sensesKey).sees) {
      stop(ctx);
      turnToPoint(ctx, trace);
      return;
    }
    const target = state.points[state.index % state.points.length];
    if (!target) return stop(ctx);
    if (state.hesitateMs < ai.hesitateMs * 0.5) {
      state.hesitateMs += ctx.dtMs;
      stop(ctx);
      turnToPoint(ctx, target);
      return;
    }
    if (state.lookMs === 0) {
      if (moveTo(ctx, target, ctx.def.speeds.investigate) === 'moving') return;
      const next = state.points[(state.index + 1) % state.points.length] as Vec2;
      state.facing = distance(self.pos, next) > 0.5 ? facingTo(self.pos, next) : self.facing;
    }
    state.lookMs += ctx.dtMs;
    stop(ctx);
    lookAround(ctx, state.facing, state.lookMs);
    if (state.lookMs >= ai.lookAroundMs * 0.7) {
      state.index++;
      state.lookMs = 0;
    }
  },
};

export default search;
