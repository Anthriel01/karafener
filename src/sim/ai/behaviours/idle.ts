/** Stand still. Lowest priority fallback. */
import type { Behaviour } from '../../contracts/behaviour';

const idle: Behaviour = {
  id: 'idle',
  canRun: () => true,
  tick(ctx) {
    ctx.self.intent.move = { x: 0, z: 0 };
    ctx.self.intent.face = null;
  },
};

export default idle;
