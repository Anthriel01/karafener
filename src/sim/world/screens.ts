/**
 * Curtains and lattices: they stop bodies and blades, pass light and sound, and change what an eye can
 * find. Sight through them is one rule for every eye, so it lives with the world.
 */
import { segmentIntersectsRect } from '../../core/geometry';
import { distance, type Vec2 } from '../../core/math';
import type { LightBand } from '../contracts/types';
import type { ScreenView } from '../contracts/view';

export type ScreenSight = 'clear' | 'shadow' | 'blocked';

export const screensBetween = (screens: readonly ScreenView[], a: Readonly<Vec2>, b: Readonly<Vec2>): ScreenView[] =>
  screens.filter((s) => !s.torn && segmentIntersectsRect(a, b, s.rect));

/**
 * A curtain shows only a figure standing in lit light beyond it, as a shadow on the cloth; a lattice
 * lets sight pass from closer than `latticeM`.
 */
export function sightThrough(
  screens: readonly ScreenView[],
  eye: Readonly<Vec2>,
  target: Readonly<Vec2>,
  targetBand: LightBand,
  latticeM: number,
): ScreenSight {
  let seen: ScreenSight = 'clear';
  for (const screen of screensBetween(screens, eye, target)) {
    if (screen.kind === 'kafes') {
      if (distance(eye, target) > latticeM) return 'blocked';
    } else if (targetBand < 2) return 'blocked';
    else seen = 'shadow';
  }
  return seen;
}
