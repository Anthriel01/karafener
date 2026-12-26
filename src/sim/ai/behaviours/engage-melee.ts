/** Holding an attack token and close: square up, then swing. Never swings at someone it cannot see. */
import { angleDiff, DEG2RAD, facingTo } from '../../../core/angle';
import { distance } from '../../../core/math';
import type { Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { chooseAttack, requestAttack } from '../attack';
import { isBusy, moveTo, stop, turnToPoint } from '../steer';
import { hasToken } from '../tokens';

const ENGAGE_M = 3.5;
const AIM_DEG = 20;

const engageMelee: Behaviour = {
  id: 'engage-melee',
  canRun: (ctx) =>
    ctx.self.awareness === 'alerted' &&
    // A swing under way is finished even if the target slips out of sight.
    (isBusy(ctx) ||
      (hasToken(ctx.world, ctx.self) &&
        ctx.self.state.get(sensesKey).sees &&
        distance(ctx.self.pos, ctx.world.player.pos) <= ENGAGE_M)),
  tick(ctx) {
    const { self, world } = ctx;
    if (isBusy(ctx)) {
      stop(ctx);
      return;
    }
    const player = world.player.pos;
    const dist = distance(self.pos, player);
    const attack = chooseAttack(ctx, dist);
    const reach = world.content.attacks.get(ctx.def.attacks[0] as string).maxRange;
    // Seen through cloth or bars: go round, a blade does not pass.
    const open = world.canReach(self.pos, player);
    if (!attack || !open || dist > reach * 0.85) {
      moveTo(ctx, player, ctx.def.speeds.chase, { alert: true });
      if (!attack || !open) return;
    } else {
      stop(ctx);
    }
    turnToPoint(ctx, player, true);
    if (Math.abs(angleDiff(self.facing, facingTo(self.pos, player))) <= AIM_DEG * DEG2RAD) requestAttack(ctx, attack);
  },
};

export default engageMelee;
