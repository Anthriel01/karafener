/** Where a straight flight first meets something during one step. Returns fractions along the step. */
import { segmentRectEntry } from '../../core/geometry';
import { lerpVec, type Vec2 } from '../../core/math';
import type { ActorState, PlayerState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';

export interface Contact {
  /** 0..1 along the step. */
  t: number;
  body: ActorState | PlayerState | null;
}

/** First `high` blocker or level edge on the segment. Low cover is flown over. */
export function wallContact(world: SimWorld, from: Vec2, to: Vec2): number | null {
  let best: number | null = null;
  const take = (t: number | null) => {
    if (t !== null && t >= 0 && t <= 1 && (best === null || t < best)) best = t;
  };
  for (const blocker of world.level.blockers) {
    if (blocker.height === 'high') take(segmentRectEntry(from, to, blocker.rect));
  }
  // A bolt goes through cloth; the bars of a lattice stop it.
  for (const screen of world.screens) {
    if (screen.kind === 'kafes' && !screen.torn) take(segmentRectEntry(from, to, screen.rect));
  }
  const { w, d } = world.level.size;
  if (to.x < 0) take(from.x / (from.x - to.x));
  if (to.x > w) take((w - from.x) / (to.x - from.x));
  if (to.z < 0) take(from.z / (from.z - to.z));
  if (to.z > d) take((d - from.z) / (to.z - from.z));
  return best;
}

/** The nearest of `bodies` the swept point passes through. */
export function bodyContact(
  from: Vec2,
  to: Vec2,
  radius: number,
  bodies: readonly (ActorState | PlayerState)[],
): Contact | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSq = dx * dx + dz * dz;
  let best: Contact | null = null;
  for (const body of bodies) {
    if (!body.alive || ('dissolved' in body && body.dissolved)) continue;
    const along = lengthSq > 0 ? ((body.pos.x - from.x) * dx + (body.pos.z - from.z) * dz) / lengthSq : 0;
    const t = Math.min(1, Math.max(0, along));
    const p = lerpVec(from, to, t);
    if (Math.hypot(body.pos.x - p.x, body.pos.z - p.z) > body.radius + radius) continue;
    if (!best || t < best.t) best = { t, body };
  }
  return best;
}
