/** Walks to the lamp that has been dark longest, heats the pipe, lights it (and in later phases another). */
import { distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { ActionState, LampState } from '../../contracts/state';
import { brainKey } from '../state';
import { halt, walkTo } from '../steer';

export interface RelightCfg {
  /** Lamps lit per heating. */
  count: number;
  heatMs: number;
  minIntervalMs: number;
  reachM: number;
}

/** The player this close is dealt with before any lamp. */
const MELEE_M = 3;

const key = defineStateKey('boss:relight', () => ({
  darkSince: new Map<string, number>(),
  litAtMs: -Infinity,
  heating: null as { lampId: string; action: ActionState } | null,
}));

/** Dark lamps that can still burn, the longest dark first. */
function darkLamps(ctx: BossContext): LampState[] {
  const { darkSince } = ctx.self.state.get(key);
  const { clockMs } = ctx.self.state.get(brainKey);
  for (const lamp of ctx.world.lamps) {
    if (lamp.lit) darkSince.delete(lamp.id);
    else if (!darkSince.has(lamp.id)) darkSince.set(lamp.id, clockMs);
  }
  return ctx.world.lamps
    .filter((lamp) => !lamp.lit && lamp.wicks > 0)
    .sort((a, b) => (darkSince.get(a.id) as number) - (darkSince.get(b.id) as number));
}

function stopHeating(ctx: BossContext): void {
  const state = ctx.self.state.get(key);
  if (!state.heating) return;
  const lamp = ctx.world.lamp(state.heating.lampId);
  if (lamp) lamp.relightProgress = 0;
  if (ctx.self.action === state.heating.action) ctx.self.action = null;
  state.heating = null;
}

function heat(ctx: BossContext, cfg: RelightCfg, dark: LampState[]): void {
  const { self, world, dtMs } = ctx;
  const state = self.state.get(key);
  const heating = state.heating;
  const lamp = heating && world.lamp(heating.lampId);
  // A stagger takes the body, and a lamp lit by other means ends the work.
  if (!heating || !lamp || lamp.lit || self.action !== heating.action) return stopHeating(ctx);
  self.state.get(brainKey).claimed = true;
  halt(ctx, lamp.pos);
  heating.action.elapsedMs += dtMs;
  lamp.relightProgress = Math.min(1, heating.action.elapsedMs / cfg.heatMs);
  if (heating.action.elapsedMs < cfg.heatMs - 1e-6) return;
  const others = dark.filter((other) => other !== lamp).slice(0, cfg.count - 1);
  stopHeating(ctx);
  for (const target of [lamp, ...others]) world.relightLamp(target.id, self.id);
  state.litAtMs = self.state.get(brainKey).clockMs;
}

const relightArena: BossMechanic<RelightCfg> = {
  id: 'relight-arena',
  tick(ctx, cfg) {
    const { self, world, def } = ctx;
    const brain = self.state.get(brainKey);
    const state = self.state.get(key);
    const dark = darkLamps(ctx);
    if (state.heating) return heat(ctx, cfg, dark);
    const target = dark[0];
    if (!target || brain.claimed || self.action || brain.clockMs - state.litAtMs < cfg.minIntervalMs) return;
    const near = !brain.lost && self.lastKnown && distance(self.pos, self.lastKnown) <= MELEE_M;
    if (brain.engaged && near) return;
    brain.claimed = true;
    if (!walkTo(ctx, target.pos, cfg.reachM, def.speeds.investigate) || !world.lamp(target.id)) return;
    const action: ActionState = {
      id: 'relight',
      phase: 'loop',
      elapsedMs: 0,
      durations: { windup: cfg.heatMs, active: 0, recover: 0 },
    };
    self.action = action;
    state.heating = { lampId: target.id, action };
  },
  exit: stopHeating,
};

export default relightArena;
