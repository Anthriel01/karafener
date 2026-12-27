/**
 * Synchronous calls between sim modules. Each service is implemented inside its owner's folder and
 * wired in `createSimulation.ts`; other modules depend only on these interfaces.
 */
import type { ContentIndex } from './content';
import type { PlayerProfile, PlayerStats } from './profile';
import type { LightFieldView } from './view';
import type { SimWorld } from './world';
import type { EntityId, Vec2 } from './types';

/** Owner: sim/light. */
export interface LightService {
  readonly field: LightFieldView;
  /** Recomputes the grid after lamps or light pools changed. */
  refresh(world: SimWorld): void;
  /** Cell indices this lamp currently lights (empty when unlit or unknown). */
  footprint(lampId: string): readonly number[];
  /** Something that cast a shadow is gone: forget the cached layers. */
  reset?(): void;
}

/** Owner: sim/nav. */
export interface NavService {
  /** Waypoints ending at `to` for a body of `radius` metres, or null when unreachable. */
  findPath(from: Readonly<Vec2>, to: Readonly<Vec2>, radius: number): Vec2[] | null;
  /** A screen was torn: routes may go through it from now on. */
  openScreen?(screenId: string): void;
}

/** Owner: sim/ai. */
export interface AlertService {
  /** Who would investigate if this lamp went out now, and which alarm ladder step that would be. */
  lampResponders(world: SimWorld, lampId: string): { actorIds: EntityId[]; step: number };
}

/** Owner: sim/progression. */
export interface ProgressionService {
  buildStats(content: ContentIndex, upgrades: readonly string[]): PlayerStats;
  /** Fills level/xp/upgrades/stats-derived fields of a fresh player from the profile. */
  initPlayer(world: SimWorld): void;
  applyUpgrade(world: SimWorld, upgradeId: string): void;
  /** Plain-JSON copy of everything that must survive death or reload. */
  snapshotProfile(world: SimWorld): PlayerProfile;
}

export interface SimServices {
  light: LightService;
  nav: NavService;
  alert: AlertService;
  progression: ProgressionService;
}
