import { describe, expect, it } from 'vitest';
import { angleDiff, facingTo, inCone, wrapAngle } from '../src/core/angle';
import { EventQueue } from '../src/core/eventQueue';
import { FixedLoop } from '../src/core/fixedLoop';
import { circleIntersectsRect, segmentRectEntry } from '../src/core/geometry';
import { length, limit, normalize } from '../src/core/math';
import { defineStateKey, StateBag } from '../src/core/stateBag';

describe('math and angles', () => {
  it('normalizes and limits vectors', () => {
    expect(normalize({ x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
    expect(length(normalize({ x: 3, z: 4 }))).toBeCloseTo(1);
    expect(length(limit({ x: 3, z: 4 }, 1))).toBeCloseTo(1);
    expect(limit({ x: 0.3, z: 0.4 }, 1)).toEqual({ x: 0.3, z: 0.4 });
  });

  it('uses 0 = +z facing', () => {
    expect(facingTo({ x: 0, z: 0 }, { x: 0, z: 1 })).toBeCloseTo(0);
    expect(facingTo({ x: 0, z: 0 }, { x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(angleDiff(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(inCone({ x: 0, z: 0 }, 0, 60, { x: 0.4, z: 1 })).toBe(true);
    expect(inCone({ x: 0, z: 0 }, 0, 60, { x: 1, z: 1 })).toBe(false);
  });
});

describe('geometry', () => {
  const rect = { x: 2, z: -1, w: 1, d: 2 };
  it('finds where a segment enters a rectangle', () => {
    expect(segmentRectEntry({ x: 0, z: 0 }, { x: 4, z: 0 }, rect)).toBeCloseTo(0.5);
    expect(segmentRectEntry({ x: 0, z: 3 }, { x: 4, z: 3 }, rect)).toBeNull();
    expect(segmentRectEntry({ x: 0, z: 0 }, { x: 1, z: 0 }, rect)).toBeNull();
  });
  it('tests circle overlap', () => {
    expect(circleIntersectsRect({ x: 1.8, z: 0 }, 0.3, rect)).toBe(true);
    expect(circleIntersectsRect({ x: 1.6, z: 0 }, 0.3, rect)).toBe(false);
  });
});

describe('FixedLoop', () => {
  it('runs whole steps, returns alpha and clamps catch-up', () => {
    let steps = 0;
    const loop = new FixedLoop({ stepMs: 10, maxSteps: 4 });
    expect(loop.advance(25, () => steps++)).toBeCloseTo(0.5);
    expect(steps).toBe(2);
    const alpha = loop.advance(10_000, () => steps++);
    expect(steps).toBe(6);
    expect(alpha).toBeGreaterThanOrEqual(0);
    expect(alpha).toBeLessThan(1);
  });
});

describe('EventQueue and StateBag', () => {
  it('delivers to subscribers and drains once', () => {
    const queue = new EventQueue<{ ping: { n: number } }>();
    const seen: number[] = [];
    const off = queue.on('ping', (e) => seen.push(e.n));
    queue.emit('ping', { n: 1 }, 7);
    off();
    queue.emit('ping', { n: 2 }, 8);
    expect(seen).toEqual([1]);
    expect(queue.drain()).toEqual([{ type: 'ping', tick: 7, n: 1 }, { type: 'ping', tick: 8, n: 2 }]);
    expect(queue.drain()).toEqual([]);
  });

  it('creates state once per bag', () => {
    const key = defineStateKey('test', () => ({ count: 0 }));
    const bag = new StateBag();
    bag.get(key).count++;
    expect(bag.get(key).count).toBe(1);
    expect(new StateBag().get(key).count).toBe(0);
  });
});
