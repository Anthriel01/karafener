/**
 * Owner: engineer L. Forge hammers, copper conduits and hanging bells. Turns raw `noise` and
 * `footstep` events into `sound`, which is what hearing listens to.
 */
import { clone, distance, type Vec2 } from '../../core/math';
import type { NoiseKind } from '../contracts/events';
import { isMasked, soundKey, type BellState, type HammerState } from '../contracts/sound';
import type { System } from '../contracts/system';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { listenBells, sweepBells } from './bells';

function emitSound(world: SimWorld, pos: Readonly<Vec2>, radius: number, sourceId: EntityId, kind: NoiseKind): void {
  // A bell is not the player's voice, whoever struck it.
  const mine = sourceId === PLAYER_ID && kind !== 'bell';
  if (mine && isMasked(world, pos)) {
    world.emit('sound:masked', { pos: clone(pos), kind });
    return;
  }
  world.emit('sound', { pos: clone(pos), radius, sourceId, kind });
  const { conduitM, echoConduitScale } = world.balance.late.sound;
  const carried = mine && world.player.stats.traits.includes('yanki') ? radius * echoConduitScale : radius;
  for (const conduit of world.level.conduits ?? []) {
    const ends = [
      [conduit.a, conduit.b],
      [conduit.b, conduit.a],
    ] as const;
    const hop = ends.find(([near]) => distance(pos, near) <= conduitM);
    if (!hop || (mine && isMasked(world, hop[1]))) continue;
    world.emit('sound', { pos: clone(hop[1]), radius: carried, sourceId, kind, via: conduit.id });
  }
}

function tickHammer(world: SimWorld, hammer: HammerState, dtMs: number): void {
  if (hammer.breaking) {
    hammer.breaking = false;
    hammer.broken = true;
    hammer.masking = false;
    world.emit('hammer:broken', { hammerId: hammer.id, pos: clone(hammer.pos) });
  }
  if (hammer.broken) return;
  const { hammerRaiseMs } = world.balance.late.sound;
  const before = hammer.msToStrike;
  hammer.msToStrike -= dtMs;
  hammer.sinceStrikeMs += dtMs;
  hammer.masking = hammer.masking && hammer.sinceStrikeMs < hammer.windowMs - 1e-6;
  const { id: hammerId, pos, radius, windowMs } = hammer;
  if (before > hammerRaiseMs && hammer.msToStrike <= hammerRaiseMs) {
    world.emit('hammer:raise', { hammerId, pos: clone(pos), radius, inMs: hammerRaiseMs });
  }
  if (hammer.msToStrike > 1e-6) return;
  hammer.msToStrike += hammer.periodMs;
  hammer.sinceStrikeMs = 0;
  hammer.masking = true;
  world.emit('hammer:strike', { hammerId, pos: clone(pos), radius, windowMs });
}

function tickBell(world: SimWorld, bell: BellState, dtMs: number): void {
  if (bell.crackedMs <= 0) return;
  bell.crackedMs = Math.max(0, bell.crackedMs - dtMs);
  if (bell.crackedMs <= 1e-6) {
    bell.crackedMs = 0;
    world.emit('bell:mended', { bellId: bell.id, pos: clone(bell.pos) });
  }
}

function listen(world: SimWorld): void {
  const state = world.state.get(soundKey);
  state.hammers = (world.level.hammers ?? []).map((h) => ({
    id: h.id,
    pos: clone(h.pos),
    radius: h.radius,
    periodMs: h.periodMs,
    basePeriodMs: h.periodMs,
    windowMs: h.windowMs,
    msToStrike: h.periodMs,
    sinceStrikeMs: 0,
    masking: false,
    broken: false,
    breaking: false,
  }));
  state.bells = (world.level.bells ?? []).map((b) => ({ id: b.id, pos: clone(b.pos), crackedMs: 0 }));

  world.events.on('noise', (e) => {
    // Steps arrive as `footstep`.
    if (e.kind !== 'footstep') emitSound(world, e.pos, e.radius, e.sourceId, e.kind);
  });
  world.events.on('footstep', (e) => {
    if (e.actorId !== PLAYER_ID || e.sneaking) return;
    const { quietSolesScale } = world.balance.late.sound;
    const soft = world.player.stats.traits.includes('keten-taban') ? quietSolesScale : 1;
    emitSound(world, e.pos, world.balance.perception.footstepRadius * soft, e.actorId, 'footstep');
  });
  world.events.on('request:hammer', ({ periodScale, broken }) => {
    for (const hammer of state.hammers) {
      if (broken) hammer.breaking = !hammer.broken;
      if (periodScale === undefined) continue;
      hammer.periodMs = hammer.basePeriodMs * periodScale;
      hammer.msToStrike = Math.min(hammer.msToStrike, hammer.periodMs);
    }
  });
  listenBells(world);
}

export function createSoundSystem(): System {
  return {
    id: 'sound',
    init: listen,
    update(world, _cmd, dtMs) {
      const state = world.state.get(soundKey);
      for (const hammer of state.hammers) tickHammer(world, hammer, dtMs);
      for (const bell of state.bells) tickBell(world, bell, dtMs);
      sweepBells(world);
    },
  };
}
