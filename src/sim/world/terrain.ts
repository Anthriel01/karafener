import { rectContains } from '../../core/geometry';
import type { Vec2 } from '../../core/math';
import type { LevelDef, TerrainPatch } from '../contracts/level';

export function patchHeight(patch: TerrainPatch, pos: Readonly<Vec2>): number {
  if (patch.kind === 'platform') return patch.y;
  const { rect, axis, from, to } = patch;
  const t = (pos[axis] - rect[axis]) / (axis === 'x' ? rect.w : rect.d);
  return from + t * (to - from);
}

/** Disjoint patches share their landing height. A discontinuous edge is always blocked. */
export function heightAt(level: Pick<LevelDef, 'terrain' | 'floors'>, pos: Readonly<Vec2>): number {
  if (level.terrain) {
    for (const patch of level.terrain) if (rectContains(patch.rect, pos)) return patchHeight(patch, pos);
  }
  let y = 0;
  for (const floor of level.floors) {
    if (floor.y && rectContains(floor.rect, pos)) y = Math.max(y, floor.y);
  }
  return y;
}
