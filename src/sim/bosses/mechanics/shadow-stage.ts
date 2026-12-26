/**
 * Hayalî works from behind the cloth: it keeps the curtain between itself and the player, then steps
 * through to strike, and back. It is seen only while its own lamp burns behind it.
 */
import { facingTo } from '../../../core/angle';
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { stageKey } from '../../contracts/stage';
import type { ActionState, LampState } from '../../contracts/state';
import { screensBetween } from '../../world/screens';
import { curtainOf } from '../curtain';
import { brainKey } from '../state';
import { halt, walkTo } from '../steer';
import { windowKey } from '../window';

export interface StageCfg {
  swapAttackId: string;
  veilMs: number;
  nearMs: number;
  standM: number;
}

/** It does not flicker: this long between one change of sides and the next. */
const SETTLE_MS = 3000;
/** It does not step out on top of the player. */
const ROOM_M = 2;

const key = defineStateKey('boss:stage', () => ({
  mode: 'veiled' as 'veiled' | 'near',
  timerMs: 0,
  nextSwapMs: 0,
  swapped: null as ActionState | null,
}));

/** The lamp on its side that throws its shadow: the nearest one, burning or not. */
function behind(ctx: BossContext, side: (p: Vec2) => number): LampState | null {
  const { self, world } = ctx;
  let best: LampState | null = null;
  for (const lamp of world.lamps) {
    if (side(lamp.pos) !== side(self.pos)) continue;
    if (!best || distance(lamp.pos, self.pos) < distance(best.pos, self.pos)) best = lamp;
  }
  return best;
}

function look(ctx: BossContext): void {
  const { self, world } = ctx;
  const stage = world.state.get(stageKey);
  const curtain = curtainOf(world);
  const lamp = curtain && behind(ctx, curtain.side);
  const backlight = lamp?.lit ? lamp.id : null;
  const open = self.state.get(windowKey).id !== '';
  const hidden =
    !!curtain &&
    !backlight &&
    !open &&
    curtain.side(self.pos) !== curtain.side(world.player.pos) &&
    screensBetween(world.screens, world.player.pos, self.pos).length > 0;
  self.veiled = hidden;
  stage.view = {
    bossId: self.id,
    veiled: hidden,
    backlightLampId: backlight,
    shadow: stage.view?.shadow ?? null,
  };
}

/** Steps through the cloth when the swap bites. */
function swap(ctx: BossContext, cfg: StageCfg): void {
  const { self, world } = ctx;
  const { action } = self;
  const state = self.state.get(key);
  if (action?.id !== cfg.swapAttackId || action.phase !== 'active' || state.swapped === action) return;
  const curtain = curtainOf(world);
  if (!curtain) return;
  state.swapped = action;
  const player = world.player.pos;
  const across = curtain.side(self.pos) !== curtain.side(player);
  const to = across
    ? curtain.spot(curtain.side(player), self.pos, cfg.standM)
    : curtain.spot(-curtain.side(player), player, cfg.standM);
  if (distance(to, player) < ROOM_M) {
    const shift = to[curtain.along] + ROOM_M <= curtain.to ? ROOM_M : -ROOM_M;
    to[curtain.along] += shift;
  }
  const from = clone(self.pos);
  self.pos = to;
  self.prevPos = clone(to);
  self.facing = facingTo(to, player);
  state.nextSwapMs = self.state.get(brainKey).clockMs + SETTLE_MS;
  world.emit('hayali:swapped', { actorId: self.id, from, to: clone(to) });
}

function perform(ctx: BossContext, cfg: StageCfg): void {
  const { self, world, def, dtMs } = ctx;
  const brain = self.state.get(brainKey);
  const state = self.state.get(key);
  const curtain = curtainOf(world);
  if (!curtain || !brain.engaged || !world.player.alive || self.state.get(windowKey).id !== '') return;
  // The show runs on through its attacks; it only changes sides with its hands free.
  state.timerMs += dtMs;
  if (state.timerMs >= (state.mode === 'veiled' ? cfg.veilMs : cfg.nearMs)) {
    state.mode = state.mode === 'veiled' ? 'near' : 'veiled';
    state.timerMs = 0;
  }
  if (self.action || brain.claimed) return;
  const target = self.lastKnown ?? world.player.pos;
  const theirs = curtain.side(target);
  const wanted = state.mode === 'veiled' ? -theirs : theirs;
  if (curtain.side(self.pos) !== wanted) {
    brain.claimed = true;
    halt(ctx, target);
    if (brain.clockMs >= state.nextSwapMs) self.intent.attack = cfg.swapAttackId;
    return;
  }
  // On the player's side the ordinary hunt does the work.
  if (state.mode === 'near') return;
  brain.claimed = true;
  const mark = curtain.spot(wanted, target, cfg.standM);
  if (walkTo(ctx, mark, 0.3, def.speeds.investigate)) halt(ctx, target);
}

const shadowStage: BossMechanic<StageCfg> = {
  id: 'shadow-stage',
  tick(ctx, cfg) {
    swap(ctx, cfg);
    perform(ctx, cfg);
    look(ctx);
  },
  exit(ctx) {
    ctx.self.veiled = false;
    const stage = ctx.world.state.get(stageKey);
    if (stage.view) stage.view = { ...stage.view, veiled: false, backlightLampId: null };
  },
};

export default shadowStage;
