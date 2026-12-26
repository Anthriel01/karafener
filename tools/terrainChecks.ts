import { rectContains } from '../src/core/geometry';
import type { Rect, Vec2 } from '../src/core/math';
import type { LevelDef, TerrainPatch } from '../src/sim/contracts/level';
import { patchHeight } from '../src/sim/world/terrain';

const epsilon = 1e-6;

function spans(r: Rect, axis: 'x' | 'z') {
  return [r[axis], r[axis] + (axis === 'x' ? r.w : r.d)];
}

function intersects(a: Rect, b: Rect) {
  return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > epsilon &&
    Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z) > epsilon;
}

/** Partition every seam at all patch and collider ends. Both surfaces are linear on each interval,
 * so comparing the two endpoints catches even narrow unguarded drops or a reversed ramp. */
export function checkTerrain(level: LevelDef): string[] {
  const patches = level.terrain ?? [];
  const errors: string[] = [];
  const valid: TerrainPatch[] = [];
  for (const [i, patch] of patches.entries()) {
    const { x, z, w, d } = patch.rect;
    const heights = patch.kind === 'platform' ? [patch.y] : [patch.from, patch.to];
    if (![x, z, w, d, ...heights].every(Number.isFinite) || w <= 0 || d <= 0 || x < 0 || z < 0 ||
      x + w > level.size.w || z + d > level.size.d ||
      (patch.kind === 'ramp' && (!['x', 'z'].includes(patch.axis) || patch.from === patch.to))) {
      errors.push('invalid terrain patch ' + i);
      continue;
    }
    if (valid.some(other => intersects(other.rect, patch.rect))) errors.push('overlapping terrain patch ' + i);
    valid.push(patch);
  }
  const rects = [...valid, ...level.blockers, ...level.floors].map(o => o.rect);
  for (const [i, patch] of valid.entries()) {
    for (const axis of ['x', 'z'] as const) {
      const along = axis === 'x' ? 'z' : 'x';
      const end = axis === 'x' ? level.size.w : level.size.d;
      const lo = patch.rect[along], hi = lo + (axis === 'x' ? patch.rect.d : patch.rect.w);
      const breaks = [...new Set(rects.flatMap(r => spans(r, along)).filter(p => p >= lo && p <= hi))].sort((a, b) => a - b);
      for (const [side, at] of spans(patch.rect, axis).entries()) {
        if (at <= epsilon || at >= end - epsilon) continue;
        const point = (t: number, offset = 0): Vec2 =>
          axis === 'x' ? { x: at + offset, z: t } : { x: t, z: at + offset };
        for (let j = 1; j < breaks.length; j++) {
          const a = breaks[j - 1]!, b = breaks[j]!;
          if (b - a <= epsilon) continue;
          const mid = (a + b) / 2;
          // Decimal rails (e.g. 22.76 + 0.24) can miss the mathematical edge by a few ulps.
          if (level.blockers.some(bl => [0, epsilon, -epsilon].some(delta => rectContains(bl.rect, point(mid, delta))))) continue;
          const beyond = point(mid, side ? epsilon : -epsilon);
          const other = valid.find(p => p !== patch && rectContains(p.rect, beyond));
          const base = Math.max(0, ...level.floors.filter(f => rectContains(f.rect, beyond)).map(f => f.y ?? 0));
          const jump = [point(a), point(b)].some(p =>
            Math.abs(patchHeight(patch, p) - (other ? patchHeight(other, p) : base)) > epsilon);
          if (jump) {
            errors.push('unguarded terrain edge at patch ' + i + ', ' + axis + '=' + at + ', ' + along + '=' + mid);
            break;
          }
        }
      }
    }
  }
  return errors;
}
