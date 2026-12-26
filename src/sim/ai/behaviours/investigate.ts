/** Something odd: stare at it, hesitate, walk over, look about. While the player is in view, only stare. */
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { lookAround, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:investigate', () => ({
  target: null as Vec2 | null,
  serial: -1,
  hesitateMs: 0,
  lookMs: 0,
  facing: 0,
  done: false,
}));

/** A newer clue closer than this to the current one does not restart the hesitation. */
const SAME_PLACE_M = 1.5;

const investigate: Behaviour = {
  id: 'investigate',
  canRun: (ctx) => ctx.self.awareness === 'suspicious' && ctx.self.state.get(sensesKey).interest !== null,
  enter(ctx) {
    const state = ctx.self.state.get(key);
    state.target = null;
    state.serial = -1;
    state.done = false;
  },
  tick(ctx) {
    const { self, world } = ctx;
    const senses = self.state.get(sensesKey);
    const state = self.state.get(key);
    const ai = world.balance.perception.ai;
    if (senses.interest && senses.interestSerial !== state.serial) {
      state.serial = senses.interestSerial;
      if (!state.target || distance(state.target, senses.interest) > SAME_PLACE_M) {
        state.hesitateMs = 0;
        state.lookMs = 0;
        state.done = false;
      }
      state.target = { ...senses.interest };
    }
    const target = state.target;
    if (!target) return stop(ctx);
    senses.investigating = !state.done;

    if (senses.sees) {
      state.hesitateMs = 0;
      stop(ctx);
      turnToPoint(ctx, target);
      return;
    }
    if (state.hesitateMs < ai.hesitateMs) {
      state.hesitateMs += ctx.dtMs;
      stop(ctx);
      turnToPoint(ctx, target);
      return;
    }
    if (state.done) return stop(ctx);
    if (state.lookMs === 0) {
      if (moveTo(ctx, target, ctx.def.speeds.investigate) === 'moving') return;
      state.facing = self.facing;
    }
    state.lookMs += ctx.dtMs;
    stop(ctx);
    lookAround(ctx, state.facing, state.lookMs);
    if (state.lookMs >= ai.lookAroundMs) state.done = true;
  },
  exit(ctx) {
    ctx.self.state.get(sensesKey).investigating = false;
  },
};

export default investigate;
