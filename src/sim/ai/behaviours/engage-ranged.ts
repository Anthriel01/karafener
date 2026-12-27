/**
 * Keep the distance, aim, loose. The aim follows the player until `aimLockMs` before release, then
 * holds, so a late step aside works. Backs off when crowded.
 */
import { facingTo } from '../../../core/angle';
import { distance, normalize, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { sensesKey } from '../../contracts/senses';
import { screensBetween } from '../../world/screens';
import { chooseAttack, requestAttack } from '../attack';
import { isBusy, lookAround, moveTo, stop, turnToPoint } from '../steer';
import { hasToken } from '../tokens';

const key = defineStateKey('ai:ranged', () => ({ flee: null as Vec2 | null, fleeReadyMs: 0, lookMs: 0 }));

const FLEE_PAUSE_MS = 2500;
const APPROACH_SLACK_M = 1.5;

/** A spot `rangedFleeM` away from the player, trying straight back first. */
function retreat(ctx: AiContext): Vec2 | null {
  const { self, world } = ctx;
  const reach = world.balance.perception.ai.rangedFleeM;
  const away = normalize({ x: self.pos.x - world.player.pos.x, z: self.pos.z - world.player.pos.z });
  const base = Math.atan2(away.x, away.z);
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6]) {
    const p = { x: self.pos.x + Math.sin(base + turn) * reach, z: self.pos.z + Math.cos(base + turn) * reach };
    const m = self.radius;
    if (p.x < m || p.z < m || p.x > world.level.size.w - m || p.z > world.level.size.d - m) continue;
    if (world.lineOfSight(self.pos, p) && world.services.nav.findPath(self.pos, p, self.radius)?.length === 1) return p;
  }
  return null;
}

/** Track the target during the draw; the combat system reads facing when the bolt leaves. */
function holdAim(ctx: AiContext, sees: boolean): void {
  const { self, world } = ctx;
  stop(ctx);
  const action = self.action;
  if (!action || !ctx.def.attacks.includes(action.id) || !sees) return;
  const lock = world.content.attacks.get(action.id).aimLockMs ?? world.balance.perception.ai.aimLockMs;
  if (action.elapsedMs < action.durations.windup - lock) {
    self.intent.face = facingTo(self.pos, world.player.pos);
  }
}

const engageRanged: Behaviour = {
  id: 'engage-ranged',
  canRun: (ctx) => ctx.self.awareness === 'alerted',
  tick(ctx) {
    const { self, world } = ctx;
    const ai = world.balance.perception.ai;
    const senses = self.state.get(sensesKey);
    const state = self.state.get(key);
    state.fleeReadyMs = Math.max(0, state.fleeReadyMs - ctx.dtMs);
    if (isBusy(ctx)) return holdAim(ctx, senses.sees);

    if (state.flee) {
      const result = moveTo(ctx, state.flee, ctx.def.speeds.chase, { alert: true });
      if (result === 'moving') return;
      state.flee = null;
    }
    const player = world.player.pos;
    if (!senses.sees) {
      const trace = self.lastKnown;
      if (trace && distance(self.pos, trace) > ai.rangedKeep * 0.6) {
        moveTo(ctx, trace, ctx.def.speeds.investigate, { alert: true });
        return;
      }
      state.lookMs += ctx.dtMs;
      stop(ctx);
      lookAround(ctx, trace ? facingTo(self.pos, trace) : self.facing, state.lookMs);
      return;
    }
    // Seen through a lattice is not a shot: a bolt only rings off the bars, so walk round them.
    if (screensBetween(world.screens, self.pos, player).some((s) => s.kind === 'kafes')) {
      moveTo(ctx, player, ctx.def.speeds.investigate, { alert: true });
      return;
    }
    const dist = distance(self.pos, player);
    if (dist < ai.rangedCloseM && state.fleeReadyMs === 0) {
      state.flee = retreat(ctx);
      state.fleeReadyMs = FLEE_PAUSE_MS;
      if (state.flee) return;
    }
    const attack = chooseAttack(ctx, dist);
    if (!attack || dist > ai.rangedKeep + APPROACH_SLACK_M) {
      moveTo(ctx, player, ctx.def.speeds.investigate, { alert: true });
      return;
    }
    stop(ctx);
    if (turnToPoint(ctx, player, true) && hasToken(world, self)) requestAttack(ctx, attack);
  },
};

export default engageRanged;
