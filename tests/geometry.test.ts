/** The slab test runs for every ray of every watcher, so it makes no arrays; it must still say what the plain one says. */
import { describe, expect, it } from 'vitest';
import { segmentRectEntry } from '../src/core/geometry';
import type { Rect, Vec2 } from '../src/core/math';
import { createRng } from '../src/core/rng';

function plain(a: Vec2, b: Vec2, r: Rect): number | null {
  let tMin = 0;
  let tMax = 1;
  const axes = [
    [a.x, b.x - a.x, r.x, r.x + r.w],
    [a.z, b.z - a.z, r.z, r.z + r.d],
  ] as const;
  for (const [start, delta, min, max] of axes) {
    if (Math.abs(delta) < 1e-12) {
      if (start < min || start > max) return null;
      continue;
    }
    let t0 = (min - start) / delta;
    let t1 = (max - start) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    tMin = Math.max(tMin, t0);
    tMax = Math.min(tMax, t1);
    if (tMin >= tMax - 1e-9) return null;
  }
  return tMin;
}

describe('segmentRectEntry', () => {
  it('agrees with the plain slab test to the last bit', () => {
    const rng = createRng(7);
    // Every third number is whole: segments along walls, corners touched exactly.
    const pick = (max: number): number => (rng.next() < 0.35 ? Math.round(rng.next() * max) : rng.next() * max);
    let hits = 0;
    for (let i = 0; i < 40000; i++) {
      const a = { x: pick(12), z: pick(12) };
      const b = { x: i % 5 === 0 ? a.x : pick(12), z: i % 7 === 0 ? a.z : pick(12) };
      const rect = { x: pick(10), z: pick(10), w: pick(4), d: pick(4) };
      const expected = plain(a, b, rect);
      if (expected !== null) hits++;
      if (!Object.is(segmentRectEntry(a, b, rect), expected)) expect({ a, b, rect }).toEqual(expected);
    }
    expect(hits).toBeGreaterThan(3000);
  });
});
