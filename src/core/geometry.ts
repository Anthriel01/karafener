/** Segment and rectangle tests on the ground plane. */
import { clamp, type Rect, type Vec2 } from './math';

export const rectContains = (r: Readonly<Rect>, p: Readonly<Vec2>): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.z >= r.z && p.z <= r.z + r.d;

export const closestPointOnRect = (r: Readonly<Rect>, p: Readonly<Vec2>): Vec2 => ({
  x: clamp(p.x, r.x, r.x + r.w),
  z: clamp(p.z, r.z, r.z + r.d),
});

/** True when the circle overlaps the rectangle (touching the edge does not count). */
export function circleIntersectsRect(center: Readonly<Vec2>, radius: number, r: Readonly<Rect>): boolean {
  const c = closestPointOnRect(r, center);
  const dx = center.x - c.x;
  const dz = center.z - c.z;
  return dx * dx + dz * dz < radius * radius;
}

/**
 * Slab test. Returns the fraction (0..1) along a→b where the segment first enters the rectangle,
 * or null when it misses. A segment starting inside returns 0.
 */
export function segmentRectEntry(a: Readonly<Vec2>, b: Readonly<Vec2>, r: Readonly<Rect>): number | null {
  let tMin = 0;
  let tMax = 1;
  for (let axis = 0; axis < 2; axis++) {
    const start = axis === 0 ? a.x : a.z;
    const delta = (axis === 0 ? b.x : b.z) - start;
    const min = axis === 0 ? r.x : r.z;
    const max = min + (axis === 0 ? r.w : r.d);
    if (Math.abs(delta) < 1e-12) {
      if (start < min || start > max) return null;
      continue;
    }
    const t0 = (min - start) / delta;
    const t1 = (max - start) / delta;
    tMin = Math.max(tMin, t0 > t1 ? t1 : t0);
    tMax = Math.min(tMax, t0 > t1 ? t0 : t1);
    // Merely touching an edge (a segment starting on a wall face and leaving it) is a miss.
    if (tMin >= tMax - 1e-9) return null;
  }
  return tMin;
}

export const segmentIntersectsRect = (a: Readonly<Vec2>, b: Readonly<Vec2>, r: Readonly<Rect>): boolean =>
  segmentRectEntry(a, b, r) !== null;

/** Shortest distance from `p` to the segment a→b. */
export function segmentDistance(p: Readonly<Vec2>, a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length > 0 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
