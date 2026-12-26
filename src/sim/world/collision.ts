/** Circle-vs-blocker movement. Both `low` and `high` blockers stop bodies; the level rectangle bounds them. */
import { closestPointOnRect, segmentIntersectsRect } from '../../core/geometry';
import { clamp, type Rect, type Vec2 } from '../../core/math';
import type { LevelDef } from '../contracts/level';
import { heightAt } from './terrain';

const ITERATIONS = 3;

/** Moves a circle by `delta`, sliding along obstacles. Returns the new centre. `extra` also stops it. */
export function moveCircle(
  level: LevelDef,
  from: Readonly<Vec2>,
  delta: Readonly<Vec2>,
  radius: number,
  extra: readonly Rect[] = [],
): Vec2 {
  const distance = Math.hypot(delta.x, delta.z);
  // Substeps keep fast movement (dash, knockback) from tunnelling through thin walls.
  const steps = Math.max(1, Math.ceil(distance / (radius * 0.5)));
  const p = { x: from.x, z: from.z };
  for (let i = 0; i < steps; i++) {
    p.x += delta.x / steps;
    p.z += delta.z / steps;
    resolveOverlaps(level, p, radius, extra);
  }
  return p;
}

function resolveOverlaps(level: LevelDef, p: Vec2, radius: number, extra: readonly Rect[]): void {
  for (let i = 0; i < ITERATIONS; i++) {
    for (const blocker of level.blockers) pushOut(p, radius, blocker.rect);
    for (const rect of extra) pushOut(p, radius, rect);
    p.x = clamp(p.x, radius, level.size.w - radius);
    p.z = clamp(p.z, radius, level.size.d - radius);
  }
}

function pushOut(p: Vec2, radius: number, r: Rect): void {
  const c = closestPointOnRect(r, p);
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= radius) return;
  if (dist > 1e-9) {
    p.x = c.x + (dx / dist) * radius;
    p.z = c.z + (dz / dist) * radius;
    return;
  }
  // Centre inside the rectangle: leave through the nearest edge.
  const left = p.x - r.x;
  const right = r.x + r.w - p.x;
  const top = p.z - r.z;
  const bottom = r.z + r.d - p.z;
  const min = Math.min(left, right, top, bottom);
  if (min === left) p.x = r.x - radius;
  else if (min === right) p.x = r.x + r.w + radius;
  else if (min === top) p.z = r.z - radius;
  else p.z = r.z + r.d + radius;
}

/** True when no `high` blocker crosses the segment. */
export function hasLineOfSight(level: LevelDef, a: Readonly<Vec2>, b: Readonly<Vec2>): boolean {
  return !level.blockers.some((bl) => bl.height === 'high' && segmentIntersectsRect(a, b, bl.rect));
}

/** Floor elevation under a point (highest matching floor, 0 when none). */
export function floorHeightAt(level: LevelDef, p: Readonly<Vec2>): number {
  if (level.terrain) return heightAt(level, p);
  let height = 0;
  for (const floor of level.floors) {
    const r = floor.rect;
    if (p.x >= r.x && p.x <= r.x + r.w && p.z >= r.z && p.z <= r.z + r.d) height = Math.max(height, floor.y ?? 0);
  }
  return height;
}
