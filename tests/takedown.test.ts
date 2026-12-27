/** The takedown on the shipped skeleton: two huge heads that must not pass through each other. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadSkeleton, type Skeleton } from './helpers/animRig';
import { playTakedown } from './helpers/takedownRig';

/** `under`: how far the hero's head may sit above the victim's shoulder, metres (a child is short). */
const VICTIMS = [
  { key: 'guard', under: 0.02 },
  { key: 'zirhli', under: 0.02 },
  { key: 'cirak', under: 0.25 },
];
/** While the blade is in: from the plunge to the start of the recovery, ms. */
const HELD = [60, 210] as const;

let skeleton: Skeleton;
beforeAll(async () => {
  skeleton = await loadSkeleton();
});

describe.each(VICTIMS)('takedown of $key', ({ key, under }) => {
  // The first two frames are the sim's own stance, 0.8 m apart, before anything has moved.
  it('keeps the two heads apart from there to the fall', () => {
    for (const frame of playTakedown(skeleton, key).filter((f) => f.ms > 30)) {
      expect(frame.gap, `${frame.ms.toFixed(0)} ms`).toBeGreaterThan(-0.05);
    }
  });

  it('puts neither head inside the other body: not its trunk, not its arms', () => {
    for (const frame of playTakedown(skeleton, key).filter((f) => f.ms > 30)) {
      const at = `${frame.ms.toFixed(0)} ms, ${frame.near}`;
      expect(frame.heroHead, at).toBeGreaterThan(-0.06);
      // The arm wraps the face it is clamping: that much of a press is the hold itself.
      expect(frame.victimHead, at).toBeGreaterThan(-0.08);
    }
  });

  it('holds low: head under the shoulder, hand on the mouth, blade in the back', () => {
    const held = playTakedown(skeleton, key, HELD[1]).filter((f) => f.ms >= HELD[0]);
    expect(held.length).toBeGreaterThan(8);
    for (const frame of held) {
      const at = `${frame.ms.toFixed(0)} ms`;
      expect(frame.gap, at).toBeGreaterThan(-0.04);
      expect(frame.overShoulder, at).toBeLessThan(under);
      if (frame.ms < 100) continue;
      expect(frame.hand, at).toBeLessThan(0.43);
      expect(frame.blade, at).toBeLessThan(0.12);
    }
  });
});
