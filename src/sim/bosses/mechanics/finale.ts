/**
 * It kneels, and the stolen shadow stands in front of the light. No blade ends this: the player
 * swallows their own shadow, the lamps go out one by one, and the shadows go back to their owners.
 */
import { facingTo } from '../../../core/angle';
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { stageKey } from '../../contracts/stage';
import type { ActionState } from '../../contracts/state';
import { curtainOf } from '../curtain';
import { brainKey } from '../state';
import { halt } from '../steer';
import { nearestLamp, relight } from './stage-lights';

export interface FinaleCfg {
  lampsOutEveryMs: number;
  /** How far in front of its lamp the shadow stands. */
  shadowM: number;
}

export const FINALE_ECHO = 'finale:shadow';
/** More than it can have left. */
const LAST_BLOW = 1e6;

const key = defineStateKey('boss:finale', () => ({
  kneel: null as ActionState | null,
  absorbed: false,
  timerMs: 0,
  done: false,
}));

/** In front of the lamp nearest the player, on the player's side of the flame. */
function shadowSpot(ctx: BossContext, cfg: FinaleCfg): Vec2 {
  const { world } = ctx;
  const lamp = nearestLamp(ctx);
  if (!lamp) return clone(world.player.pos);
  relight(ctx, lamp);
  const curtain = curtainOf(world);
  const away = distance(lamp.pos, world.player.pos);
  const towards = away > 0.5 ? world.player.pos : curtain ? curtain.spot(curtain.side(lamp.pos), lamp.pos, 0) : lamp.pos;
  const length = Math.max(1e-6, distance(lamp.pos, towards));
  return {
    x: lamp.pos.x + ((towards.x - lamp.pos.x) / length) * cfg.shadowM,
    z: lamp.pos.z + ((towards.z - lamp.pos.z) / length) * cfg.shadowM,
  };
}

/** Its puppets come apart with it: they do not die, they stop being. */
function unsew(ctx: BossContext): void {
  for (const actor of ctx.world.actors) {
    if (actor === ctx.self || !actor.alive) continue;
    Object.assign(actor, { alive: false, dissolved: true, hp: 0, action: null });
  }
}

function open(ctx: BossContext, cfg: FinaleCfg): void {
  const { self, world } = ctx;
  unsew(ctx);
  const pos = shadowSpot(ctx, cfg);
  // The stage hands' last work: every lamp burns, to go out one by one.
  for (const lamp of world.lamps) if (!lamp.cut) relight(ctx, lamp);
  world.echoes.push({ id: FINALE_ECHO, pos: clone(pos), embers: 0, mendCharges: 0 });
  const stage = world.state.get(stageKey);
  if (stage.view) {
    const facing = facingTo(pos, world.player.pos);
    const shadow = { pos: clone(pos), prevPos: clone(pos), facing, action: null, frozen: true };
    stage.view = { ...stage.view, veiled: false, backlightLampId: null, shadow };
  }
  self.veiled = false;
  world.emit('boss:finale', { actorId: self.id, stage: 'kneel', pos: clone(self.pos) });
}

function darken(ctx: BossContext, cfg: FinaleCfg): void {
  const { self, world, dtMs } = ctx;
  const state = self.state.get(key);
  state.timerMs -= dtMs;
  if (state.timerMs > 0) return;
  state.timerMs = cfg.lampsOutEveryMs;
  const lamp = world.lamps.find((l) => l.lit);
  if (lamp) {
    world.snuffLamp(lamp.id, self.id);
    world.emit('boss:finale', { actorId: self.id, stage: 'lamp-out', pos: clone(lamp.pos) });
    return;
  }
  state.done = true;
  world.emit('boss:finale', { actorId: self.id, stage: 'done', pos: clone(self.pos) });
  world.emit('request:damage', {
    sourceId: self.id,
    targetId: self.id,
    attackId: 'stolen-shadow',
    damage: LAST_BLOW,
    hitstopMs: 0,
    kind: 'hazard',
  });
}

const finale: BossMechanic<FinaleCfg> = {
  id: 'finale',
  enter: open,
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const state = self.state.get(key);
    self.state.get(brainKey).claimed = true;
    halt(ctx);
    self.intent.attack = null;
    state.kneel ??= { id: 'kneel', phase: 'loop', elapsedMs: 0, durations: { windup: 0, active: 0, recover: 0 } };
    state.kneel.elapsedMs += ctx.dtMs;
    self.action = state.kneel;
    if (!state.absorbed) {
      if (world.echoes.some((e) => e.id === FINALE_ECHO)) return;
      state.absorbed = true;
      state.timerMs = cfg.lampsOutEveryMs;
      const stage = world.state.get(stageKey);
      const pos = clone(stage.view?.shadow?.pos ?? self.pos);
      if (stage.view) stage.view = { ...stage.view, shadow: null };
      world.emit('boss:finale', { actorId: self.id, stage: 'absorbed', pos });
    }
    if (!state.done) darken(ctx, cfg);
  },
};

export default finale;
