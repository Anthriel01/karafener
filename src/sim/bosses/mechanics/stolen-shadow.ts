/**
 * The player's own shadow, played back from across the curtain. Only what was done in lit light or
 * dusk is learned; time spent in the dark is a gap, and the shadow stands still through it.
 */
import { angleDiff, DEG2RAD, facingTo } from '../../../core/angle';
import { clone, distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { mirrored, mirroredFacing, stageKey } from '../../contracts/stage';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID } from '../../contracts/types';
import { curtainOf } from '../curtain';

export interface StolenCfg {
  delayMs: number;
  damage: number;
  reachM: number;
  arcDeg: number;
}

/** The name its blows go by. */
const BLOW = 'stolen-shadow';
/** A loosed arrow comes back as a straight line this long and this wide. */
const ARROW = { id: 'arrow', reachM: 9, halfWidthM: 0.25, windupMs: 120 };
/** A sample this much older than it should be is passed over in silence (the delay shortened). */
const STALE_MS = 100;
const HITSTOP_MS = 80;

interface Sample {
  atMs: number;
  /** Null while the player was in the dark. */
  pos: Vec2 | null;
  facing: number;
  attack: string | null;
}

const key = defineStateKey('boss:stolen', () => ({
  clockMs: 0,
  samples: [] as Sample[],
  swung: null as ActionState | null,
  lastShot: 0,
  strikes: [] as { atMs: number; pos: Vec2; facing: number; attackId: string }[],
  swing: null as { id: string; startMs: number; windup: number; active: number; recover: number } | null,
}));

function record(ctx: BossContext): void {
  const { self, world } = ctx;
  const { player } = world;
  const state = self.state.get(key);
  let attack: string | null = null;
  let facing = player.facing;
  if (player.action && player.action !== state.swung && player.action.id.startsWith('dagger')) attack = player.action.id;
  state.swung = player.action as ActionState | null;
  for (const shot of world.projectiles) {
    if (shot.ownerId !== PLAYER_ID || shot.id <= state.lastShot) continue;
    state.lastShot = shot.id;
    attack = ARROW.id;
    facing = facingTo({ x: 0, z: 0 }, shot.velocity);
  }
  const learned = player.alive && player.band > 0;
  state.samples.push({
    atMs: state.clockMs,
    pos: learned ? clone(player.pos) : null,
    facing,
    attack: learned ? attack : null,
  });
}

function replay(ctx: BossContext, cfg: StolenCfg): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  const stage = world.state.get(stageKey);
  const curtain = curtainOf(world);
  if (!curtain || !stage.view) return;
  const due = state.clockMs - cfg.delayMs;
  let shadow = stage.view.shadow;
  if (shadow) shadow.prevPos = clone(shadow.pos);
  while (state.samples.length > 0 && (state.samples[0] as Sample).atMs <= due + 1e-6) {
    const sample = state.samples.shift() as Sample;
    if (!sample.pos) {
      if (shadow) shadow.frozen = true;
      continue;
    }
    const pos = mirrored(curtain.line, sample.pos);
    const facing = mirroredFacing(curtain.line, sample.facing);
    if (!shadow) shadow = { pos, prevPos: clone(pos), facing, action: null, frozen: false };
    else Object.assign(shadow, { pos, facing, frozen: false });
    if (!sample.attack || sample.atMs < due - STALE_MS) continue;
    const arrow = sample.attack === ARROW.id;
    const def = arrow ? null : world.content.attacks.get(sample.attack);
    const windup = def?.windupMs ?? ARROW.windupMs;
    state.swing = {
      id: sample.attack,
      startMs: state.clockMs,
      windup,
      active: def?.activeMs ?? ctx.dtMs,
      recover: def?.recoverMs ?? ARROW.windupMs,
    };
    state.strikes.push({ atMs: state.clockMs + windup, pos: clone(pos), facing, attackId: sample.attack });
    world.emit('shadow:attack', { actorId: self.id, pos: clone(pos), facing, attackId: sample.attack });
  }
  stage.view = { ...stage.view, shadow };
}

/** Does the replayed blade or arrow find the player? */
function finds(ctx: BossContext, cfg: StolenCfg, from: Vec2, facing: number, attackId: string): boolean {
  const { player } = ctx.world;
  const away = distance(from, player.pos);
  const off = angleDiff(facing, facingTo(from, player.pos));
  if (!ctx.world.canReach(from, player.pos)) return false;
  if (attackId === ARROW.id) {
    const beside = Math.abs(Math.sin(off)) * away;
    return away <= ARROW.reachM && Math.cos(off) > 0 && beside <= ARROW.halfWidthM + player.radius;
  }
  return away <= cfg.reachM + player.radius && Math.abs(off) <= (cfg.arcDeg * DEG2RAD) / 2;
}

function strike(ctx: BossContext, cfg: StolenCfg): void {
  const { self, world } = ctx;
  const state = self.state.get(key);
  state.strikes = state.strikes.filter((blow) => {
    if (blow.atMs > state.clockMs + 1e-6) return true;
    if (world.player.alive && finds(ctx, cfg, blow.pos, blow.facing, blow.attackId)) {
      world.emit('request:damage', {
        sourceId: self.id,
        targetId: PLAYER_ID,
        attackId: BLOW,
        damage: cfg.damage,
        hitstopMs: HITSTOP_MS,
        kind: 'hazard',
        from: blow.pos,
      });
    }
    return false;
  });
}

/** The blade the view shows: the same timeline its owner swung. */
function pose(ctx: BossContext): void {
  const state = ctx.self.state.get(key);
  const shadow = ctx.world.state.get(stageKey).view?.shadow;
  if (!shadow) return;
  const { swing } = state;
  const elapsedMs = swing ? state.clockMs - swing.startMs : 0;
  if (!swing || elapsedMs >= swing.windup + swing.active + swing.recover) {
    state.swing = null;
    shadow.action = null;
    return;
  }
  const phase = elapsedMs < swing.windup ? 'windup' : elapsedMs < swing.windup + swing.active ? 'active' : 'recover';
  const { id, windup, active, recover } = swing;
  shadow.action = { id, phase, elapsedMs, durations: { windup, active, recover } };
}

const stolenShadow: BossMechanic<StolenCfg> = {
  id: 'stolen-shadow',
  tick(ctx, cfg) {
    ctx.self.state.get(key).clockMs += ctx.dtMs;
    record(ctx);
    replay(ctx, cfg);
    strike(ctx, cfg);
    pose(ctx);
  },
  exit(ctx) {
    const state = ctx.self.state.get(key);
    state.samples.length = 0;
    state.strikes.length = 0;
    state.swing = null;
    const stage = ctx.world.state.get(stageKey);
    if (stage.view) stage.view = { ...stage.view, shadow: null };
  },
};

export default stolenShadow;
