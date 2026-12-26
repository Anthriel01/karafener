/**
 * Lamp keeper protocol: look up, walk over, work for four seconds with the back turned, spend a wick.
 * A `watch` job (the second responder) stands by the lamp and looks outward instead.
 */
import { facingTo } from '../../../core/angle';
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import type { LampState } from '../../contracts/state';
import { currentJob, finishJob } from '../alarm';
import { lookAround, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:relight', () => ({
  lampId: '',
  stand: null as Vec2 | null,
  noticeMs: 0,
  workMs: 0,
  working: false,
}));

const WORK_M = 0.8;
const WATCH_M = 1.6;
const WATCH_MS = 5000;

/**
 * A place `reach` metres from the lamp with a clear line to it, the side nearest to `from` first, so a
 * lamp on a wall is never tended from behind the wall.
 */
function standPoint(ctx: AiContext, lamp: LampState, from: number, reach: number): Vec2 {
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
    if (ctx.world.lineOfSight(start, p)) return p;
  }
  return at(0);
}

function abandon(ctx: AiContext): void {
  const state = ctx.self.state.get(key);
  const lamp = ctx.world.lamp(state.lampId);
  if (state.working && lamp) lamp.relightProgress = 0;
  if (ctx.self.action?.id === 'relight') ctx.self.action = null;
  state.working = false;
  state.workMs = 0;
}

function work(ctx: AiContext, lamp: LampState): void {
  const state = ctx.self.state.get(key);
  const total = lamp.relightMs ?? lamp.def.relightMs;
  // Something else took the body (a hit, a stagger): start over.
  if (ctx.self.action && ctx.self.action.id !== 'relight') return abandon(ctx);
  if (state.working && !ctx.self.action) state.workMs = 0;
  state.working = true;
  state.workMs += ctx.dtMs;
  lamp.relightProgress = Math.min(1, state.workMs / total);
  ctx.self.action = {
    id: 'relight',
    phase: 'loop',
    elapsedMs: state.workMs,
    durations: { windup: total, active: 0, recover: 0 },
  };
  if (state.workMs < total) return;
  abandon(ctx);
  ctx.world.relightLamp(lamp.id, ctx.self.id);
}

const relight: Behaviour = {
  id: 'relight',
  canRun: (ctx) =>
    (ctx.self.awareness === 'unaware' || ctx.self.awareness === 'uneasy') &&
    currentJob(ctx.world, ctx.self.id) !== undefined,
  tick(ctx) {
    const { self, world } = ctx;
    const job = currentJob(world, self.id);
    if (!job) return stop(ctx);
    const lamp = world.lamp(job.lampId);
    const state = self.state.get(key);
    if (!lamp || lamp.lit) {
      abandon(ctx);
      return finishJob(world, self.id);
    }
    if (state.lampId !== job.lampId) {
      abandon(ctx);
      state.lampId = job.lampId;
      state.stand = null;
      state.noticeMs = 0;
    }
    if (state.noticeMs < world.balance.perception.ai.hesitateMs) {
      state.noticeMs += ctx.dtMs;
      stop(ctx);
      turnToPoint(ctx, lamp.pos);
      return;
    }
    const working = job.kind === 'relight' && lamp.wicks > 0;
    if (!state.stand) {
      const toMe = facingTo(lamp.pos, self.pos);
      // The watcher takes the far side so the pair covers both ways.
      state.stand = working
        ? standPoint(ctx, lamp, toMe, WORK_M)
        : standPoint(ctx, lamp, toMe + Math.PI, WATCH_M);
    }
    if (state.workMs === 0 || (working && distance(self.pos, state.stand) > 0.6)) {
      const result = moveTo(ctx, state.stand, ctx.def.speeds.investigate);
      if (result === 'unreachable') return finishJob(world, self.id);
      if (result === 'moving') {
        if (state.working) abandon(ctx);
        return;
      }
    }
    stop(ctx);
    if (working) {
      // Turn to the lamp before the work starts: from here on the back is exposed.
      if (turnToPoint(ctx, lamp.pos) || state.working) work(ctx, lamp);
      return;
    }
    state.workMs += ctx.dtMs;
    lookAround(ctx, facingTo(lamp.pos, self.pos), state.workMs);
    if (state.workMs >= WATCH_MS) {
      state.workMs = 0;
      finishJob(world, self.id);
    }
  },
  exit(ctx) {
    abandon(ctx);
    const state = ctx.self.state.get(key);
    state.noticeMs = 0;
    // The next job picks its own stand, even at the same lamp.
    state.lampId = '';
    state.stand = null;
  },
};

export default relight;
