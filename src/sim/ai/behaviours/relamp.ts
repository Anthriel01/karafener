/** A bearer without light: run to the nearest burning lamp and take a flame; with none, leave by the door. */
import { facingTo } from '../../../core/angle';
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import type { LampState } from '../../contracts/state';
import { handlampKey, lightHandlamp } from '../handlamp';
import { standPoint } from '../stand';
import { isBusy, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:relamp', () => ({ lampId: '', stand: null as Vec2 | null, workMs: 0 }));

const WORK_M = 1;

const nearestLit = (ctx: AiContext): LampState | undefined =>
  ctx.world.lamps
    .filter((l) => l.lit)
    .sort((a, b) => distance(ctx.self.pos, a.pos) - distance(ctx.self.pos, b.pos))[0];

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
    const lamp = nearestLit(ctx);
    if (!lamp) {
      drop(ctx);
      const door = nearestDoor(ctx);
      if (door) moveTo(ctx, door, ctx.def.speeds.investigate, { alert: true });
      else stop(ctx);
      return;
    }
    if (state.lampId !== lamp.id || !state.stand) {
      drop(ctx);
      state.lampId = lamp.id;
      state.stand = standPoint(ctx, lamp, facingTo(lamp.pos, self.pos), WORK_M);
    }
    if (state.workMs === 0 && moveTo(ctx, state.stand, ctx.def.speeds.chase, { alert: true }) === 'moving') return;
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
    lightHandlamp(world, self);
    world.emit('handlamp:lit', { actorId: self.id, pos: { x: self.pos.x, z: self.pos.z } });
  },
  exit(ctx) {
    drop(ctx);
    ctx.self.state.get(key).stand = null;
  },
};

export default relamp;
