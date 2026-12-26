/** Character materials: matte Lambert that reads the light grid and can flash copper on a hit. */
import { Mesh, MeshBasicMaterial, MeshLambertMaterial, type Material, type MeshStandardMaterial, type Object3D, type Texture } from 'three';
import type { LightMaterialPatcher } from '../contracts';

export interface CharacterMaterials {
  readonly all: readonly MeshLambertMaterial[];
  /** Shared by every material of one character, so the whole body and props flash together. */
  readonly flash: { value: number };
}

/** Lantern panes: their own light, never darkened by the grid. */
const flameGlass = new MeshBasicMaterial({ color: 0xffb350 });

/** `metalGlint`: watchmen keep a catch of light on their armour. */
export function dressCharacter(root: Object3D, patcher: LightMaterialPatcher, metalGlint = false): CharacterMaterials {
  const flash = { value: 0 };
  // Culling is off on every mesh: skinned bounds do not follow the animation.
  const byTexture = new Map<Texture | null, MeshLambertMaterial>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const source = node.material as MeshStandardMaterial;
    node.frustumCulled = false;
    if (source.name === 'glass') {
      node.material = flameGlass;
      return;
    }
    let material = byTexture.get(source.map);
    if (!material) {
      material = new MeshLambertMaterial({ map: source.map, side: source.side });
      material.userData.kfFlash = flash;
      material.userData.kfGlint = metalGlint;
      patcher.patch(material, 'character');
      byTexture.set(source.map, material);
    }
    node.material = material;
    node.castShadow = true;
    node.receiveShadow = false;
  });
  return { all: [...byTexture.values()], flash };
}

export const disposeMaterials = (materials: readonly Material[]): void => {
  for (const material of materials) material.dispose();
};
