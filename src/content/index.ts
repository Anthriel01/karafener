/** The content index: every definition file registers itself here; adding content adds a file. */
import { registryFromModules } from '../core/registry';
import type {
  AnimSetDef,
  AttackDef,
  BossDef,
  ContentIndex,
  EnemyDef,
  LampDef,
  ProjectileDef,
  UpgradeDef,
} from '../sim/contracts/content';
import type { LevelDef } from '../sim/contracts/level';
import { balance } from './balance';

// Vite requires the glob options to be literal.
const enemies = registryFromModules<EnemyDef>('enemy', import.meta.glob('./enemies/*.ts', { eager: true }));
const bosses = registryFromModules<BossDef>('boss', import.meta.glob('./bosses/*.ts', { eager: true }));

export const content: ContentIndex = {
  balance,
  startLevelId: 'gumruk-sokak',
  enemies,
  bosses,
  attacks: registryFromModules<AttackDef>('attack', import.meta.glob('./attacks/*.ts', { eager: true })),
  upgrades: registryFromModules<UpgradeDef>('upgrade', import.meta.glob('./upgrades/*.ts', { eager: true })),
  lamps: registryFromModules<LampDef>('lamp', import.meta.glob('./lamps/*.ts', { eager: true })),
  levels: registryFromModules<LevelDef>('level', import.meta.glob('./levels/*.ts', { eager: true })),
  projectiles: registryFromModules<ProjectileDef>('projectile', import.meta.glob('./projectiles/*.ts', { eager: true })),
  animsets: registryFromModules<AnimSetDef>('animset', import.meta.glob('./animsets/*.ts', { eager: true })),
  actorDef: (id) => (enemies.has(id) || !bosses.has(id) ? enemies.get(id) : bosses.get(id)),
};
