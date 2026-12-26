/** Owner: engineer A. Skeleton: straight line, ignores obstacles. */
import { clone } from '../../core/math';
import type { LevelDef } from '../contracts/level';
import type { NavService } from '../contracts/services';

export function createNavService(_level: LevelDef): NavService {
  return { findPath: (_from, to) => [clone(to)] };
}
