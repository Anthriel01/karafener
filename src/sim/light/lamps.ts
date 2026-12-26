/** One light's reach over the grid: smooth radial falloff, clipped by `high` blockers. */
import { segmentRectEntry } from '../../core/geometry';
import type { Rect, Vec2 } from '../../core/math';
import type { LevelDef } from '../contracts/level';

export interface Layer {
  /** Cells this light reaches, ascending, and the light each one receives (same order). */
  readonly cells: Int32Array;
  readonly values: Float32Array;
}

export interface Grid {
  readonly cellSize: number;
  readonly width: number;
  readonly height: number;
}

/** Blockers are shrunk by this so a light standing against a wall face is not inside its shadow. */
const EPS = 0.02;

export function falloff(distance: number, radius: number, core: number): number {
  const t = (distance / radius - core) / (1 - core);
  if (t <= 0) return 1;
  return t >= 1 ? 0 : 1 - t * t * (3 - 2 * t);
}

/** Exact per-cell segment test from the light to every cell centre in range. */
export function computeLayer(
  level: LevelDef,
  grid: Grid,
  pos: Readonly<Vec2>,
  radius: number,
  peak: number,
  core: number,
): Layer {
  const walls: Rect[] = [];
  for (const { rect, height } of level.blockers) {
    if (height !== 'high') continue;
    if (rect.x > pos.x + radius || rect.x + rect.w < pos.x - radius) continue;
    if (rect.z > pos.z + radius || rect.z + rect.d < pos.z - radius) continue;
    const inner = { x: rect.x + EPS, z: rect.z + EPS, w: rect.w - 2 * EPS, d: rect.d - 2 * EPS };
    // A lamp mounted inside a wall block shines out of it rather than being swallowed by it.
    if (pos.x >= inner.x && pos.x <= inner.x + inner.w && pos.z >= inner.z && pos.z <= inner.z + inner.d) continue;
    walls.push(inner);
  }

  const size = grid.cellSize;
  const x0 = Math.max(0, Math.floor((pos.x - radius) / size));
  const x1 = Math.min(grid.width - 1, Math.floor((pos.x + radius) / size));
  const z0 = Math.max(0, Math.floor((pos.z - radius) / size));
  const z1 = Math.min(grid.height - 1, Math.floor((pos.z + radius) / size));
  const cells: number[] = [];
  const values: number[] = [];
  const centre = { x: 0, z: 0 };
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      centre.x = (x + 0.5) * size;
      centre.z = (z + 0.5) * size;
      const value = peak * falloff(Math.hypot(centre.x - pos.x, centre.z - pos.z), radius, core);
      if (value <= 0 || walls.some((r) => segmentRectEntry(pos, centre, r) !== null)) continue;
      cells.push(z * grid.width + x);
      values.push(value);
    }
  }
  return { cells: Int32Array.from(cells), values: Float32Array.from(values) };
}
