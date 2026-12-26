/** Owner: engineer L. Too much darkness has a price (DESIGN §12 "Zemheri"). */
import { facingTo } from '../../core/angle';
import { clamp, clone, distance, type Vec2 } from '../../core/math';
import type { ZemheriBalance } from '../contracts/balance';
import { isMasked } from '../contracts/sound';
import type { System } from '../contracts/system';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { zemheriKey, type BeastState } from '../contracts/zemheri';
import { moveCircle } from '../world/collision';

/** The light around the player is looked at this often, over points this far apart. */
const SAMPLE_MS = 100;
const SAMPLE_M = 0.5;
const REPATH_MS = 300;
/** Faster than this is movement it can hear. */
const STILL = 0.2;
/** Where it drifts when it hears nothing: within this of the player, or on past the last sound. */
const DRIFT_M = 4;

function darkAround(world: SimWorld, around: number): boolean {
  const { pos } = world.player;
  for (let x = -around; x <= around; x += SAMPLE_M) {
    for (let z = -around; z <= around; z += SAMPLE_M) {
      if (x * x + z * z > around * around) continue;
      if (world.light.bandAt({ x: pos.x + x, z: pos.z + z }) > 0) return false;
    }
  }
  return true;
}

/** The nearest point of the level's edge that is still far enough to be fair. */
function entry(world: SimWorld, b: ZemheriBalance): Vec2 {
  const { pos } = world.player;
  const { w, d } = world.level.size;
  const inset = b.radius + 0.1;
  const x = clamp(pos.x, inset, w - inset);
  const z = clamp(pos.z, inset, d - inset);
  const edges = [
    { x, z: inset },
    { x, z: d - inset },
    { x: inset, z },
    { x: w - inset, z },
  ];
  const sorted = edges.sort((a, c) => distance(a, pos) - distance(c, pos));
  const fair = sorted.find((e) => distance(e, pos) >= b.enterFarM) ?? (sorted[sorted.length - 1] as Vec2);
  return moveCircle(world.level, fair, { x: 0, z: 0 }, b.radius);
}

function enter(world: SimWorld): void {
  const b = world.balance.late.zemheri;
  const state = world.state.get(zemheriKey);
  const pos = entry(world, b);
  const id = world.nextId();
  state.beast = {
    id,
    pos,
    prevPos: clone(pos),
    facing: facingTo(pos, world.player.pos),
    hunting: false,
    target: null,
    unheardMs: 1e9,
    touchMs: 0,
    path: [],
    repathMs: 0,
  };
  state.stage = 'hunting';
  world.emit('zemheri:entered', { pos: clone(pos), id });
}

function leave(world: SimWorld): void {
  const state = world.state.get(zemheriKey);
  if (state.stage !== 'none') world.emit('zemheri:chill', { on: false });
  state.stage = 'none';
  state.darkMs = 0;
  state.dark = false;
  state.beast = null;
}

/** Any flame near it: a burning lamp, an arrow's glow, a lantern. Soot is no light. */
function lightNear(world: SimWorld, beast: BeastState, reach: number): boolean {
  const near = (pos: Readonly<Vec2>): boolean => distance(pos, beast.pos) <= reach && world.lineOfSight(beast.pos, pos);
  return (
    world.lamps.some((lamp) => lamp.lit && near(lamp.pos)) ||
    world.lightPools.some((pool) => pool.source !== 'soot' && near(pool.pos))
  );
}

function listen(world: SimWorld, beast: BeastState, dtMs: number): void {
  const b = world.balance.late.zemheri;
  const { player } = world;
  const moving = player.alive && Math.hypot(player.velocity.x, player.velocity.z) > STILL;
  beast.unheardMs += dtMs;
  if (moving && distance(beast.pos, player.pos) <= b.hearM && !isMasked(world, player.pos)) {
    beast.unheardMs = 0;
    beast.target = clone(player.pos);
  }
  beast.hunting = beast.unheardMs <= b.heardMs;
}

/** Somewhere about the player: a still one is walked past, not found. */
function drift(world: SimWorld): Vec2 {
  const { w, d } = world.level.size;
  const about = world.player.pos;
  const x = about.x + world.rng.range(-DRIFT_M, DRIFT_M);
  const z = about.z + world.rng.range(-DRIFT_M, DRIFT_M);
  return { x: clamp(x, 1, w - 1), z: clamp(z, 1, d - 1) };
}

function walk(world: SimWorld, beast: BeastState, dtMs: number): void {
  const b = world.balance.late.zemheri;
  if (!beast.target || distance(beast.pos, beast.target) <= 0.3) {
    beast.target = drift(world);
    beast.path = [];
  }
  beast.repathMs -= dtMs;
  if (beast.repathMs <= 0 || beast.path.length === 0) {
    beast.path = world.services.nav.findPath(beast.pos, beast.target, b.radius) ?? [clone(beast.target)];
    beast.repathMs = REPATH_MS;
  }
  while (beast.path.length > 1 && distance(beast.pos, beast.path[0] as Vec2) <= 0.3) beast.path.shift();
  const next = (beast.path[0] ?? beast.target) as Vec2;
  const left = distance(beast.pos, next);
  if (left < 1e-6) return;
  const step = Math.min(left, (b.speed * dtMs) / 1000);
  const delta = { x: ((next.x - beast.pos.x) / left) * step, z: ((next.z - beast.pos.z) / left) * step };
  beast.facing = facingTo(beast.pos, next);
  beast.pos = moveCircle(world.level, beast.pos, delta, b.radius);
}

function touch(world: SimWorld, beast: BeastState, dtMs: number): void {
  const b = world.balance.late.zemheri;
  const { player } = world;
  beast.touchMs = Math.max(0, beast.touchMs - dtMs);
  if (!beast.hunting || beast.touchMs > 0 || !player.alive) return;
  if (distance(beast.pos, player.pos) > b.radius + player.radius + 0.1) return;
  beast.touchMs = b.touchCooldownMs;
  world.emit('zemheri:struck', { pos: clone(beast.pos) });
  world.emit('request:damage', {
    sourceId: beast.id,
    targetId: PLAYER_ID,
    attackId: 'zemheri-touch',
    damage: b.damage,
    hitstopMs: b.hitstopMs,
    kind: 'hazard',
  });
}

function hunt(world: SimWorld, beast: BeastState, dtMs: number): void {
  beast.prevPos = clone(beast.pos);
  if (lightNear(world, beast, world.balance.late.zemheri.banishM)) {
    world.emit('zemheri:banished', { pos: clone(beast.pos) });
    leave(world);
    return;
  }
  listen(world, beast, dtMs);
  walk(world, beast, dtMs);
  touch(world, beast, dtMs);
}

function wait(world: SimWorld, dtMs: number): void {
  const b = world.balance.late.zemheri;
  const state = world.state.get(zemheriKey);
  state.sampleMs -= dtMs;
  if (state.sampleMs <= 0) {
    state.sampleMs += SAMPLE_MS;
    state.dark = darkAround(world, b.aroundM);
  }
  if (!state.dark) {
    if (state.stage !== 'none' || state.darkMs > 0) leave(world);
    return;
  }
  state.darkMs += dtMs;
  if (state.stage === 'none' && state.darkMs >= b.chillMs - 1e-6) {
    state.stage = 'chill';
    world.emit('zemheri:chill', { on: true });
  }
  const enterMs = world.player.stats.traits.includes('kis-nefesi') ? b.winterBreathMs : b.enterMs;
  if (state.darkMs >= enterMs - 1e-6) enter(world);
}

export function createZemheriSystem(): System {
  return {
    id: 'zemheri',
    update(world, _cmd, dtMs) {
      if (!world.level.zemheri || !world.player.alive) return;
      const { beast } = world.state.get(zemheriKey);
      if (beast) hunt(world, beast, dtMs);
      else wait(world, dtMs);
    },
  };
}
