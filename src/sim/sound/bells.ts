/** Ringing a hanging bell with the dagger or an arrow. */
import { angleDiff, DEG2RAD, facingTo } from '../../core/angle';
import { clone, distance, type Vec2 } from '../../core/math';
import { soundKey, type BellState } from '../contracts/sound';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

/** Half the width of the hanging bronze: a blade that reaches it rings it. */
const BELL_BODY_M = 0.35;

export function ring(world: SimWorld, bell: BellState, byId: EntityId): void {
  const event = { bellId: bell.id, pos: clone(bell.pos), byId };
  if (bell.crackedMs > 0) {
    world.emit('bell:dull', event);
    return;
  }
  world.emit('bell:rung', event);
  world.makeNoise(bell.pos, world.balance.late.sound.bellRadius, byId, 'bell');
}

function segmentNear(p: Readonly<Vec2>, a: Readonly<Vec2>, b: Readonly<Vec2>, reach: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq)) : 0;
  return distance(p, { x: a.x + dx * t, z: a.z + dz * t }) <= reach;
}

/** A player bolt that passed a bell this step rings it, once. */
function sweepBolt(world: SimWorld, id: EntityId): void {
  const bolt = world.projectiles.find((p) => p.id === id);
  if (!bolt || bolt.ownerId !== PLAYER_ID) return;
  const { struck, bells } = world.state.get(soundKey);
  for (const bell of bells) {
    const mark = `${bolt.id}:${bell.id}`;
    if (struck.includes(mark) || !segmentNear(bell.pos, bolt.prevPos, bolt.pos, world.balance.late.sound.bellHitM)) continue;
    struck.push(mark);
    ring(world, bell, PLAYER_ID);
  }
}

/** One blade, one stroke: the mark lasts while the same attack is running. */
function sweepBlade(world: SimWorld): void {
  const { player } = world;
  const state = world.state.get(soundKey);
  const { action } = player;
  if (!action || !world.content.attacks.has(action.id) || action.phase === 'windup') {
    state.struck = state.struck.filter((mark) => !mark.startsWith('blade:'));
    return;
  }
  if (action.phase !== 'active') return;
  const { shape } = world.content.attacks.get(action.id);
  if (shape.kind !== 'arc') return;
  for (const bell of state.bells) {
    const mark = `blade:${bell.id}`;
    const d = distance(player.pos, bell.pos);
    if (state.struck.includes(mark) || d > shape.range + BELL_BODY_M) continue;
    const slack = Math.asin(Math.min(1, BELL_BODY_M / Math.max(d, 1e-6)));
    const off = Math.abs(angleDiff(player.facing, facingTo(player.pos, bell.pos)));
    if (d > BELL_BODY_M && off > (shape.angleDeg * DEG2RAD) / 2 + slack) continue;
    if (!world.lineOfSight(player.pos, bell.pos)) continue;
    state.struck.push(mark);
    ring(world, bell, PLAYER_ID);
  }
}

export function sweepBells(world: SimWorld): void {
  sweepBlade(world);
  for (const bolt of world.projectiles) if (!bolt.stuck) sweepBolt(world, bolt.id);
  // Marks of bolts that are gone are dropped.
  const state = world.state.get(soundKey);
  state.struck = state.struck.filter(
    (mark) => mark.startsWith('blade:') || world.projectiles.some((p) => mark.startsWith(`${p.id}:`)),
  );
}

export function listenBells(world: SimWorld): void {
  // A bolt that lands is gone before the next update: take its last step now.
  world.events.on('arrow:landed', (e) => sweepBolt(world, e.projectileId));
  world.events.on('request:bell-crack', ({ bellId, ms }) => {
    const bell = world.state.get(soundKey).bells.find((b) => b.id === bellId);
    if (!bell) return;
    bell.crackedMs = ms;
    world.emit('bell:cracked', { bellId, pos: clone(bell.pos), ms });
  });
}
