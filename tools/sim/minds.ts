/** Every file in `minds/` registers itself. */
import { registryFromModules, type Registry } from '../../src/core/registry';
import type { BossMind } from './mindTypes';

type Entry = BossMind & { id: string };

const modules = import.meta.glob<{ default: BossMind }>('./minds/*.ts', { eager: true });

export const minds: Registry<Entry> = registryFromModules<Entry>(
  'boss mind',
  Object.fromEntries(
    Object.entries(modules).map(([path, m]) => [path, { default: { ...m.default, id: m.default.boss } }]),
  ),
);
