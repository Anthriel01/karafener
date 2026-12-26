/** Every file in `mechanics/` (default export) registers itself. */
import { registryFromModules } from '../../core/registry';
import type { BossMechanic } from '../contracts/behaviour';

export const mechanics = registryFromModules<BossMechanic>(
  'boss mechanic',
  import.meta.glob('./mechanics/*.ts', { eager: true }),
);
