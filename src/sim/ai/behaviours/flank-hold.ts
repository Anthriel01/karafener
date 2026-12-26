/** No token: circle just out of reach, eyes on the player. */
import { facingTo } from '../../../core/angle';
import { distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { moveTo } from '../steer';
import { hasToken } from '../tokens';

const key = defineStateKey('ai:flank', () => ({ side: 0 }));

const STEP_RAD = 0.5;

const flankHold: Behaviour = {
  id: 'flank-hold',
  canRun: (ctx) =>
    ctx.self.awareness === 'alerted' &&
    !hasToken(ctx.world, ctx.self) &&
    ctx.self.state.get(sensesKey).sees &&
    distance(ctx.self.pos, ctx.world.player.pos) <= ctx.world.balance.perception.ai.flankRadius + 2,
  tick(ctx) {
    const { self, world } = ctx;
    const state = self.state.get(key);
    if (!state.side) state.side = self.id % 2 ? 1 : -1;
    const player = world.player.pos;
    const radius = world.balance.perception.ai.flankRadius;
    const angle = facingTo(player, self.pos) + STEP_RAD * state.side;
    const goal = { x: player.x + Math.sin(angle) * radius, z: player.z + Math.cos(angle) * radius };
    const result = moveTo(ctx, goal, ctx.def.speeds.investigate, { look: player, alert: true });
    // A wall on that side: go the other way round.
    if (result === 'unreachable' || !world.lineOfSight(player, goal)) state.side = -state.side;
  },
};

export default flankHold;
