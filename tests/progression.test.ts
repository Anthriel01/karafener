import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { xpToNext } from '../src/sim';

describe('xp curve (DESIGN §5)', () => {
  const curve = content.balance.progression;
  it('matches the designed values and never passes the cap', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => xpToNext(n, curve))).toEqual([200, 250, 290, 325, 360, 390, 415]);
    expect(xpToNext(100, curve)).toBeLessThanOrEqual(600);
  });
});
