/** It beats the forge hammer into a faster rhythm: the cover comes more often. */
import type { BossMechanic } from '../../contracts/behaviour';
import '../../contracts/sound';

export interface QuickenCfg {
  periodScale: number;
}

const hammerQuicken: BossMechanic<QuickenCfg> = {
  id: 'hammer-quicken',
  enter(ctx, cfg) {
    ctx.world.emit('request:hammer', { periodScale: cfg.periodScale });
  },
  tick() {},
};

export default hammerQuicken;
