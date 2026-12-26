/**
 * The stage hands keep its lamps burning, wicks or no wicks: the fight can never be left with
 * nothing to cut. In the last act one lamp is left, the one the player stands by.
 */
import { distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { LampState } from '../../contracts/state';
import { windowKey } from '../window';

export interface StageLightsCfg {
  everyMs: number;
  keepOne?: boolean;
}

const key = defineStateKey('boss:lights', () => ({
  timerMs: 0,
  keptId: null as string | null,
  darkSince: new Map<string, number>(),
  clockMs: 0,
}));

export function relight(ctx: BossContext, lamp: LampState): void {
  if (lamp.lit) return;
  lamp.wicks = Math.max(1, lamp.wicks);
  ctx.world.relightLamp(lamp.id, ctx.self.id);
}

/** The lamp nearest the player. */
export function nearestLamp(ctx: BossContext): LampState | null {
  const { pos } = ctx.world.player;
  let best: LampState | null = null;
  for (const lamp of ctx.world.lamps) {
    if (!lamp.cut && (!best || distance(lamp.pos, pos) < distance(best.pos, pos))) best = lamp;
  }
  return best;
}

function keepOne(ctx: BossContext): void {
  const state = ctx.self.state.get(key);
  if (state.keptId !== null) return;
  const kept = nearestLamp(ctx);
  if (!kept) return;
  state.keptId = kept.id;
  state.timerMs = 0;
  relight(ctx, kept);
  for (const lamp of ctx.world.lamps) {
    if (lamp !== kept) ctx.world.snuffLamp(lamp.id, ctx.self.id);
  }
}

const stageLights: BossMechanic<StageLightsCfg> = {
  id: 'stage-lights',
  tick(ctx, cfg) {
    const { self, world, dtMs } = ctx;
    const state = self.state.get(key);
    state.clockMs += dtMs;
    if (cfg.keepOne) keepOne(ctx);
    for (const lamp of world.lamps) {
      if (lamp.lit) state.darkSince.delete(lamp.id);
      else if (!state.darkSince.has(lamp.id)) state.darkSince.set(lamp.id, state.clockMs);
    }
    // The opening is the player's: the hands wait it out.
    if (self.state.get(windowKey).id !== '') return;
    const dark = world.lamps
      .filter((lamp) => !lamp.lit && !lamp.cut && (state.keptId === null || lamp.id === state.keptId))
      .sort((a, b) => (state.darkSince.get(a.id) as number) - (state.darkSince.get(b.id) as number));
    if (dark.length === 0) {
      state.timerMs = 0;
      return;
    }
    state.timerMs += dtMs;
    if (state.timerMs < cfg.everyMs) return;
    state.timerMs = 0;
    relight(ctx, dark[0] as LampState);
  },
};

export default stageLights;
