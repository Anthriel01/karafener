import { describe, expect, it } from 'vitest';
import { crackPaths, formatDuration, onLastWick, wickFills, wickMark } from '../src/ui/hudModel';

describe('hud model', () => {
  const thresholds = [1, 0.66, 0.3];

  it('burns the boss wicks one phase at a time', () => {
    expect(wickFills(1, thresholds)).toEqual([1, 1, 1]);
    const [first, second, third] = wickFills(0.48, thresholds);
    expect([first, third]).toEqual([0, 1]);
    expect(second).toBeCloseTo(0.5);
    expect(wickFills(0, thresholds)).toEqual([0, 0, 0]);
  });

  it('notches the wick where the best try ended, and only a real try', () => {
    expect(wickMark(1, thresholds)).toBeNull();
    expect(wickMark(0, thresholds)).toBeNull();
    const mark = wickMark(0.15, thresholds);
    expect(mark?.wick).toBe(2);
    expect(mark?.at).toBeCloseTo(0.5);
    expect(wickMark(0.83, thresholds)?.wick).toBe(0);
  });

  it('knows when only the last wick burns', () => {
    expect(onLastWick(0.3, thresholds)).toBe(true);
    expect(onLastWick(0.31, thresholds)).toBe(false);
    expect(onLastWick(0, thresholds)).toBe(false);
  });

  it('cracks the health line only past the current health', () => {
    expect(crackPaths(1, 200, 14)).toEqual({ whole: 'M0 7H200', broken: '' });
    const half = crackPaths(0.5, 200, 14);
    expect(half.whole).toBe('M0 7H100');
    expect(half.broken.startsWith('M100 7')).toBe(true);
    expect(crackPaths(0, 200, 14).whole).toBe('');
  });

  it('formats times', () => {
    expect(formatDuration(65_400)).toBe('1:05');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });
});
