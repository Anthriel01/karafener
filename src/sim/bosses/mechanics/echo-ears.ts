/**
 * A blind boss hunts the last thing it heard or felt, whatever the light. Nothing new for a while and
 * the player is lost to it: it walks to the trace and attacks nothing it cannot hear.
 */
import { clone, distance } from '../../../core/math';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { BossDef } from '../../contracts/content';
import { sensesKey, setAwareness } from '../../contracts/senses';
import { isMasked } from '../../contracts/sound';
import { brainKey, earsKey } from '../state';

export interface EarsCfg {
  /** Nothing heard for this long: lost. */
  forgetMs: number;
}

/** Slower than this is standing still. */
const STILL = 0.2;
/** Bodies this close touch. */
const TOUCH_M = 0.15;

/** Footfalls close by, a body it bumps into, a blade in its own flesh. */
function feel(ctx: BossContext): void {
  const { self, world } = ctx;
  const { player } = world;
  const ears = self.state.get(earsKey);
  const brain = self.state.get(brainKey);
  const struck = brain.hits > ears.hitsSeen;
  ears.hitsSeen = brain.hits;
  if (!player.alive) return;
  const away = distance(self.pos, player.pos);
  const moving = Math.hypot(player.velocity.x, player.velocity.z) > STILL;
  const creeping =
    ears.deafMs <= 0 && moving && away <= ((ctx.def as BossDef).ears?.sneakM ?? 0) && !isMasked(world, player.pos);
  const touching = away <= self.radius + player.radius + TOUCH_M;
  if (struck || creeping || touching) ears.heard = { ...clone(player.pos), atMs: brain.clockMs };
}

const echoEars: BossMechanic<EarsCfg> = {
  id: 'echo-ears',
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const brain = self.state.get(brainKey);
    feel(ctx);
    const { heard } = self.state.get(earsKey);
    if (!heard) return;
    brain.engaged = true;
    brain.lost = brain.clockMs - heard.atMs > cfg.forgetMs;
    // Sight means nothing to it: where perception may have written, the ears write last.
    self.lastKnown = { x: heard.x, z: heard.z };
    setAwareness(world, self, 'alerted');
    const senses = self.state.get(sensesKey);
    senses.msSinceSeen = 0;
    senses.msSinceStimulus = 0;
  },
};

export default echoEars;
