/** Run to where the player is, or was last seen; there, look around. */
import { distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { lookAround, moveTo, stop, turnToPoint } from '../steer';

const key = defineStateKey('ai:chase', () => ({ lookMs: 0, facing: 0 }));

/** Close enough; no pushing into the player. */
const FACE_OFF_M = 1.2;

const chase: Behaviour = {
  id: 'chase',
  canRun: (ctx) => ctx.self.awareness === 'alerted',
  tick(ctx) {
    const { self, world } = ctx;
    const senses = self.state.get(sensesKey);
    const state = self.state.get(key);
    const target = senses.sees ? world.player.pos : self.lastKnown;
    if (!target) return stop(ctx);
    if (senses.sees && distance(self.pos, target) <= FACE_OFF_M && world.canReach(self.pos, target)) {
      stop(ctx);
      turnToPoint(ctx, target, true);
      return;
    }
    if (moveTo(ctx, target, ctx.def.speeds.chase, { alert: true }) === 'moving') {
      state.lookMs = 0;
      return;
    }
    if (state.lookMs === 0) state.facing = self.facing;
    state.lookMs += ctx.dtMs;
    lookAround(ctx, state.facing, state.lookMs);
  },
};

export default chase;
