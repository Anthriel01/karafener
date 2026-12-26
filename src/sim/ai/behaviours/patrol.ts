/** Walk the route, or stand at the post. Glances about; does it more when uneasy. */
import { distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { brainOf } from '../state';
import { lookAround, moveTo, stop, turnTo } from '../steer';

const key = defineStateKey('ai:patrol', () => ({ index: 0, waitMs: 0, facing: 0 }));

function idleGlance(ctx: AiContext, facing: number, waitMs: number): void {
  stop(ctx);
  if (ctx.self.awareness === 'uneasy') lookAround(ctx, facing, waitMs, 1.2);
  else turnTo(ctx, facing + Math.sin(waitMs / 900) * 0.25);
}

const patrol: Behaviour = {
  id: 'patrol',
  canRun: () => true,
  tick(ctx) {
    const { self } = ctx;
    const state = self.state.get(key);
    const brain = brainOf(self);
    const speed = ctx.def.speeds.patrol;
    const point = self.patrol[state.index % Math.max(1, self.patrol.length)];
    if (!point) {
      const post = brain.post ?? self.pos;
      if (distance(self.pos, post) > 0.4) {
        state.waitMs = 0;
        moveTo(ctx, post, speed);
        return;
      }
      state.waitMs += ctx.dtMs;
      idleGlance(ctx, brain.postFacing, state.waitMs);
      return;
    }
    if (state.waitMs === 0) {
      const result = moveTo(ctx, point.pos, speed);
      if (result === 'moving') return;
      // An unreachable point is skipped rather than waited at.
      state.facing = point.look ?? self.facing;
    }
    state.waitMs += ctx.dtMs;
    idleGlance(ctx, state.facing, state.waitMs);
    if (state.waitMs >= (point.waitMs ?? 0)) {
      state.index = (state.index + 1) % self.patrol.length;
      state.waitMs = 0;
    }
  },
  exit(ctx) {
    ctx.self.state.get(key).waitMs = 0;
  },
};

export default patrol;
