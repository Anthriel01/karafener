/** It breaks the forge hammer: nothing covers the player's noise any more. */
import type { BossMechanic } from '../../contracts/behaviour';
import '../../contracts/sound';

const hammerBreak: BossMechanic = {
  id: 'hammer-break',
  enter(ctx) {
    ctx.world.emit('request:hammer', { broken: true });
  },
  tick() {},
};

export default hammerBreak;
