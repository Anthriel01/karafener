/** 8-way A* over a NavGrid; diagonals never cut a blocked corner. */
import type { NavGrid } from './grid';

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/** Binary heap of cell indices ordered by an external score (ties broken by index, so deterministic). */
class Heap {
  private readonly items: number[] = [];

  constructor(private readonly score: Float64Array) {}

  get size(): number {
    return this.items.length;
  }

  private less(a: number, b: number): boolean {
    const d = (this.score[a] as number) - (this.score[b] as number);
    return d < 0 || (d === 0 && a < b);
  }

  push(value: number): void {
    const items = this.items;
    let i = items.length;
    items.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(value, items[parent] as number)) break;
      items[i] = items[parent] as number;
      i = parent;
    }
    items[i] = value;
  }

  pop(): number {
    const items = this.items;
    const top = items[0] as number;
    const last = items.pop() as number;
    if (items.length) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= items.length) break;
        if (child + 1 < items.length && this.less(items[child + 1] as number, items[child] as number)) child++;
        if (!this.less(items[child] as number, last)) break;
        items[i] = items[child] as number;
        i = child;
      }
      items[i] = last;
    }
    return top;
  }
}

/** Cell path from start to goal (both free, same component), or null. */
export function searchGrid(grid: NavGrid, start: number, goal: number): number[] | null {
  const { width, height, component } = grid;
  const cost = new Float64Array(component.length).fill(Infinity);
  const score = new Float64Array(component.length);
  const from = new Int32Array(component.length).fill(-1);
  const closed = new Uint8Array(component.length);
  const gx = goal % width;
  const gz = (goal - gx) / width;
  const estimate = (x: number, z: number) => {
    const dx = Math.abs(x - gx);
    const dz = Math.abs(z - gz);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const open = new Heap(score);
  cost[start] = 0;
  open.push(start);
  while (open.size) {
    const i = open.pop();
    if (i === goal) {
      const path = [i];
      for (let p = from[i] as number; p >= 0; p = from[p] as number) path.push(p);
      return path.reverse();
    }
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % width;
    const z = (i - x) / width;
    for (const [dx, dz] of DIRS) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const n = nz * width + nx;
      if (!component[n] || closed[n]) continue;
      if (dx && dz && (!component[z * width + nx] || !component[nz * width + x])) continue;
      const next = (cost[i] as number) + (dx && dz ? Math.SQRT2 : 1);
      if (next >= (cost[n] as number)) continue;
      cost[n] = next;
      score[n] = next + estimate(nx, nz) * 1.001;
      from[n] = i;
      open.push(n);
    }
  }
  return null;
}
