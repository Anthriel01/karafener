/** Walkability grid for one body radius, with connected components so dead ends cost nothing. */
import { closestPointOnRect, segmentIntersectsRect } from '../../core/geometry';
import type { Rect, Vec2 } from '../../core/math';
import type { LevelDef } from '../contracts/level';

/** Slack so a body resting against a wall still counts as standing on free ground. */
const SLACK = 0.02;

function pointSegmentDistance(p: Readonly<Vec2>, a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

export class NavGrid {
  readonly width: number;
  readonly height: number;
  /** 0 = blocked, otherwise the connected component of the cell. */
  readonly component: Int32Array;
  private readonly rects: readonly Rect[];
  private readonly clearance: number;

  constructor(
    private readonly level: LevelDef,
    readonly cellSize: number,
    radius: number,
    extra: readonly Rect[] = [],
  ) {
    this.clearance = radius - SLACK;
    this.rects = [...level.blockers.map((b) => b.rect), ...extra];
    this.width = Math.ceil(level.size.w / cellSize);
    this.height = Math.ceil(level.size.d / cellSize);
    this.component = new Int32Array(this.width * this.height);
    this.flood();
  }

  centre(index: number): Vec2 {
    return {
      x: (index % this.width + 0.5) * this.cellSize,
      z: (Math.floor(index / this.width) + 0.5) * this.cellSize,
    };
  }

  pointFree(p: Readonly<Vec2>): boolean {
    const c = this.clearance;
    if (p.x < c || p.z < c || p.x > this.level.size.w - c || p.z > this.level.size.d - c) return false;
    return this.rects.every((r) => {
      const q = closestPointOnRect(r, p);
      return Math.hypot(p.x - q.x, p.z - q.z) >= c;
    });
  }

  /** True when the body can walk the straight line (both ends assumed inside the level). */
  segmentFree(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean {
    const c = this.clearance;
    return this.rects.every((r) => {
      if (Math.max(a.x, b.x) < r.x - c || Math.min(a.x, b.x) > r.x + r.w + c) return true;
      if (Math.max(a.z, b.z) < r.z - c || Math.min(a.z, b.z) > r.z + r.d + c) return true;
      if (segmentIntersectsRect(a, b, r)) return false;
      for (const end of [a, b]) {
        const q = closestPointOnRect(r, end);
        if (Math.hypot(end.x - q.x, end.z - q.z) < c) return false;
      }
      const corners = [
        { x: r.x, z: r.z },
        { x: r.x + r.w, z: r.z },
        { x: r.x, z: r.z + r.d },
        { x: r.x + r.w, z: r.z + r.d },
      ];
      return corners.every((corner) => pointSegmentDistance(corner, a, b) >= c);
    });
  }

  /** Free cell closest to `p` (within 3 m), or -1. */
  nearestFree(p: Readonly<Vec2>): number {
    const cx = Math.max(0, Math.min(this.width - 1, Math.floor(p.x / this.cellSize)));
    const cz = Math.max(0, Math.min(this.height - 1, Math.floor(p.z / this.cellSize)));
    if (this.component[cz * this.width + cx]) return cz * this.width + cx;
    const reach = Math.ceil(3 / this.cellSize);
    let best = -1;
    let bestD = Infinity;
    for (let ring = 1; ring <= reach && best < 0; ring++) {
      for (let z = cz - ring; z <= cz + ring; z++) {
        for (let x = cx - ring; x <= cx + ring; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== ring) continue;
          if (x < 0 || z < 0 || x >= this.width || z >= this.height) continue;
          const i = z * this.width + x;
          if (!this.component[i]) continue;
          const d = Math.hypot((x + 0.5) * this.cellSize - p.x, (z + 0.5) * this.cellSize - p.z);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    return best;
  }

  private flood(): void {
    const { width, height, component } = this;
    const open = new Uint8Array(component.length);
    for (let i = 0; i < component.length; i++) open[i] = this.pointFree(this.centre(i)) ? 1 : 0;
    let label = 0;
    const stack: number[] = [];
    for (let seed = 0; seed < component.length; seed++) {
      if (!open[seed] || component[seed]) continue;
      component[seed] = ++label;
      stack.push(seed);
      while (stack.length) {
        const i = stack.pop() as number;
        const x = i % width;
        const z = (i - x) / width;
        for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]] as const) {
          const n = nz * width + nx;
          if (nx < 0 || nz < 0 || nx >= width || nz >= height || !open[n] || component[n]) continue;
          component[n] = label;
          stack.push(n);
        }
      }
    }
  }
}
