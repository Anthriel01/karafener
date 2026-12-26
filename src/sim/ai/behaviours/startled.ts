/** The catch-them window: rooted, turning towards the trace. The shout leaves when it ends. */
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { stop, turnToPoint } from '../steer';

function clear(ctx: AiContext): void {
  if (ctx.self.action?.id === 'startle') ctx.self.action = null;
}

const startled: Behaviour = {
  id: 'startled',
  canRun: (ctx) => ctx.self.awareness === 'startled',
  tick(ctx) {
    const { self } = ctx;
    const senses = self.state.get(sensesKey);
    stop(ctx);
    if (self.lastKnown) turnToPoint(ctx, self.lastKnown, true);
    if (!self.action || self.action.id === 'startle') {
      self.action = {
        id: 'startle',
        phase: 'windup',
        elapsedMs: senses.stateMs,
        durations: { windup: senses.startleMs, active: 0, recover: 0 },
      };
    }
  },
  exit: clear,
};

export default startled;
