/** Every file in `behaviours/` (default export) registers itself. */
import { registryFromModules } from '../../core/registry';
import type { Behaviour } from '../contracts/behaviour';

export const behaviours = registryFromModules<Behaviour>(
  'behaviour',
  import.meta.glob('./behaviours/*.ts', { eager: true }),
);
