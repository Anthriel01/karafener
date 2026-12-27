import { describe, expect, it } from 'vitest';
import { QualityLadder } from '../src/render/light/quality';

/** Runs `seconds` of frames whose length depends on the scale; returns every scale that was used. */
function run(ladder: QualityLadder, seconds: number, frame: (scale: number, i: number) => number): number[] {
  const used = [ladder.scale];
  for (let ms = 0, i = 0; ms < seconds * 1000; i++) {
    const dt = frame(ladder.scale, i);
    ms += dt;
    if (ladder.sample(dt)) used.push(ladder.scale);
  }
  return used;
}

describe('quality ladder', () => {
  it('keeps full size on a steady 60 Hz screen, jitter included', () => {
    expect(run(new QualityLadder(), 60, (_, i) => 16.67 + (i % 2 ? 0.6 : -0.6))).toEqual([1]);
  });

  it('keeps full size on a 144 Hz screen that shows every second or third refresh', () => {
    expect(run(new QualityLadder(), 60, (_, i) => (i % 3 ? 13.9 : 6.9))).toEqual([1]);
  });

  it('is not moved by one bad second', () => {
    const ladder = new QualityLadder();
    run(ladder, 5, () => 16.7);
    run(ladder, 1, () => 33.3);
    expect(run(ladder, 5, () => 16.7)).toEqual([1]);
  });

  it('goes down only as far as the picture needs', () => {
    const ladder = new QualityLadder();
    run(ladder, 12, (scale, i) => (scale > 0.85 && i % (scale > 0.95 ? 2 : 4) === 0 ? 33.3 : 16.7));
    expect(ladder.scale).toBe(0.8);
  });

  it('keeps going down when one step is not enough to show', () => {
    const ladder = new QualityLadder();
    run(ladder, 12, (scale, i) => (scale > 0.85 && i % 3 === 0 ? 33.3 : 16.7));
    expect(ladder.scale).toBe(0.8);
  });

  it('comes back at 60 Hz once the load is gone', () => {
    const ladder = new QualityLadder();
    run(ladder, 12, (scale, i) => (scale > 0.85 && i % (scale > 0.95 ? 2 : 4) === 0 ? 33.3 : 16.7));
    run(ladder, 60, () => 16.7);
    expect(ladder.scale).toBe(1);
  });

  it('tries a finer picture less and less often when it keeps stuttering', () => {
    const steps = run(new QualityLadder(), 300, (scale, i) => (scale > 0.95 && i % 3 === 0 ? 33.3 : 16.7));
    // 6, 12, 24, 48 and 96 s apart; every 6 s would make some seventy changes.
    expect(steps.length).toBeLessThan(16);
  });

  it('gives the pixels back when they were not the reason', () => {
    const ladder = new QualityLadder();
    const used = run(ladder, 60, (_, i) => (i % 3 === 0 ? 33.3 : 16.7));
    expect(Math.min(...used)).toBe(0.8);
    // Two steps down and one jump back per try, three tries a minute.
    expect(used.length).toBeLessThanOrEqual(10);
    expect(used.filter((scale) => scale === 1).length).toBeGreaterThan(2);
  });

  it('obeys a fixed choice', () => {
    const ladder = new QualityLadder();
    ladder.set('low');
    expect(run(ladder, 20, () => 40)).toEqual([0.625]);
  });
});
