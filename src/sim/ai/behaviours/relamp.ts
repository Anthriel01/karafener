/**
 * A bearer without light: run to the nearest burning lamp he can walk to and take a flame, which costs
 * that lamp a wick. With none to be had he leaves by the door.
 */
import { facingTo } from '../../../core/angle';
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import type { LampState } from '../../contracts/state';
import { handlampKey, lightHandlamp } from '../handlamp';
import { standPoint } from '../stand';
import { isBusy, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:relamp', () => ({ lampId: '', stand: null as Vec2 | null, workMs: 0, waitMs: 0 }));

const WORK_M = 1;
/** How long before a bearer with no lamp to go to looks for one again. */
const LOOK_AGAIN_MS = 1000;

const hasFlame = (lamp: LampState | undefined): boolean => !!lamp && lamp.lit && lamp.wicks > 0;

/** Picks the nearest lamp with a flame to spare that has a way to it. */
function choose(ctx: AiContext): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const lamps = world.lamps
    .filter(hasFlame)
    .sort((a, b) => distance(self.pos, a.pos) - distance(self.pos, b.pos));
  for (const lamp of lamps) {
    const stand = standPoint(ctx, lamp, facingTo(lamp.pos, self.pos), WORK_M);
    if (!world.services.nav.findPath(self.pos, stand, self.radius)) continue;
    state.lampId = lamp.id;
    state.stand = stand;
    return;
  }
  state.waitMs = LOOK_AGAIN_MS;
}

function withdraw(ctx: AiContext): void {
  const door = nearestDoor(ctx);
  if (door) moveTo(ctx, door, ctx.def.speeds.investigate, { alert: true });
  else stop(ctx);
}

function nearestDoor(ctx: AiContext): Vec2 | null {
  const doors = ctx.world.level.exits.map((e) => ({ x: e.rect.x + e.rect.w / 2, z: e.rect.z + e.rect.d / 2 }));
  return doors.sort((a, b) => distance(ctx.self.pos, a) - distance(ctx.self.pos, b))[0] ?? null;
}

function drop(ctx: AiContext): void {
  ctx.self.state.get(key).workMs = 0;
  if (ctx.self.action?.id === 'relight') ctx.self.action = null;
}

const relamp: Behaviour = {
  id: 'relamp',
  canRun: (ctx) =>
    ctx.def.handlamp !== undefined && !ctx.self.state.get(handlampKey).lit && ctx.self.awareness !== 'startled',
  tick(ctx) {
    const { self, world } = ctx;
    const state = self.state.get(key);
    if (isBusy(ctx)) {
      drop(ctx);
      return stop(ctx);
    }
    if (!state.stand || !hasFlame(world.lamp(state.lampId))) {
      drop(ctx);
      state.stand = null;
      state.waitMs -= ctx.dtMs;
      if (state.waitMs <= 0) choose(ctx);
    }
    const lamp = world.lamp(state.lampId);
    if (!state.stand || !lamp) return withdraw(ctx);
    if (state.workMs === 0) {
      const result = moveTo(ctx, state.stand, ctx.def.speeds.chase, { alert: true });
      if (result === 'unreachable') state.stand = null;
      if (result !== 'arrived') return;
    }
    stop(ctx);
    if (!turnToPoint(ctx, lamp.pos) && state.workMs === 0) return;
    const total = ctx.def.handlamp?.relightMs ?? 0;
    state.workMs += ctx.dtMs;
    self.action = {
      id: 'relight',
      phase: 'loop',
      elapsedMs: state.workMs,
      durations: { windup: total, active: 0, recover: 0 },
    };
    if (state.workMs < total) return;
    drop(ctx);
    state.stand = null;
    lamp.wicks -= 1;
    lightHandlamp(world, self);
    world.emit('handlamp:lit', { actorId: self.id, pos: { x: self.pos.x, z: self.pos.z } });
  },
  exit(ctx) {
    drop(ctx);
    const state = ctx.self.state.get(key);
    state.stand = null;
    state.waitMs = 0;
  },
};

export default relamp;
