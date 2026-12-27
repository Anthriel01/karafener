/** The hand bell: rooted, he lifts it; a blow starts him over, and it rings once per alarm. */
import { clone } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import type { EntityId, Vec2 } from '../../contracts/types';
import { stop, turnToPoint } from '../steer';

declare module '../../contracts/events' {
  interface SimEventMap {
    'handbell:rung': { actorId: EntityId; pos: Vec2; radius: number };
  }
}

const key = defineStateKey('ai:ring-bell', () => ({ ringMs: 0, rung: false }));

function lower(ctx: AiContext): void {
  if (ctx.self.action?.id === 'ring') ctx.self.action = null;
  ctx.self.state.get(key).ringMs = 0;
}

const ringBell: Behaviour = {
  id: 'ring-bell',
  canRun(ctx) {
    const { awareness, state } = ctx.self;
    const senses = state.get(sensesKey);
    if (awareness !== 'searching' && awareness !== 'alerted') {
      // Calm again: the next alarm is a new one.
      if (awareness !== 'startled') {
        state.get(key).rung = false;
        senses.muted = false;
      }
      return false;
    }
    // Struck in the catch window: silenced, bell and all.
    return !!ctx.def.handbell && !state.get(key).rung && !senses.muted;
  },
  tick(ctx) {
    const { self, world } = ctx;
    const bell = ctx.def.handbell!;
    const state = self.state.get(key);
    stop(ctx);
    if (self.lastKnown) turnToPoint(ctx, self.lastKnown);
    // Something else took the body.
    if (self.action && self.action.id !== 'ring') {
      state.ringMs = 0;
      return;
    }
    // The action was wiped under him (a finished flinch): the arm starts from the bottom.
    if (!self.action) state.ringMs = 0;
    state.ringMs += ctx.dtMs;
    self.action = {
      id: 'ring',
      phase: 'windup',
      elapsedMs: state.ringMs,
      durations: { windup: bell.ringMs, active: 0, recover: 0 },
    };
    if (state.ringMs < bell.ringMs) return;
    lower(ctx);
    state.rung = true;
    world.emit('handbell:rung', { actorId: self.id, pos: clone(self.pos), radius: bell.radius });
    world.emit('alarm:shout', { actorId: self.id, pos: clone(self.pos), radius: bell.radius });
  },
  exit: lower,
};

export default ringBell;
