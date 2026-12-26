import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';

const take = (seed: number, n = 20) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('rng', () => {
  it('is deterministic per seed', () => {
    expect(take(42)).toEqual(take(42));
    expect(take(42)).not.toEqual(take(43));
  });
  it('stays in range', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng.range(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThan(5);
      expect([0, 1, 2]).toContain(rng.int(3));
    }
    expect(() => rng.pick([])).toThrow();
  });
});
