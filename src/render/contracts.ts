/**
 * Seams inside the render layer, so the character/lighting side and the environment side can be built
 * independently. Implementations: `render/light/` (patcher) and `render/environment/` (builder).
 */
import type { Material, Object3D } from 'three';
import type { LevelDef } from '../sim/contracts/level';
import type { WorldView } from '../sim/contracts/view';

export type SurfaceKind = 'floor' | 'wall' | 'prop' | 'character';

/** Makes a material sample the sim light grid. Must be called once per material, before first render. */
export interface LightMaterialPatcher {
  patch(material: Material, kind: SurfaceKind): void;
}

/** The static world of one level plus its lamp fixtures. */
export interface EnvironmentView {
  readonly root: Object3D;
  /** Lamp id to the point its flame sits at; effects attach here. */
  readonly lampAnchors: ReadonlyMap<string, Object3D>;
  /** Called every rendered frame; reacts to lamp state (glass glow, relight progress). */
  update(view: WorldView, deltaMs: number): void;
  dispose(): void;
}

export type BuildEnvironment = (level: LevelDef, patcher: LightMaterialPatcher) => Promise<EnvironmentView>;
