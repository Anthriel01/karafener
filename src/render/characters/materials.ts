/** Character materials: matte Lambert that reads the light grid and can flash copper on a hit. */
import { Color, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, SkinnedMesh, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import type { LightMaterialPatcher } from '../contracts';

export interface CharacterMaterials {
  readonly all: readonly MeshLambertMaterial[];
  /** Shared by every material of one character, so the whole body and props flash together. */
  readonly flash: { value: number };
}

/** Three shares one shadow material; a prop's own keeps it from switching programs between body and prop. */
const rigidShadow = new MeshDepthMaterial();

/** Lantern panes: their own light, never darkened by the grid. */
const flameGlass = new MeshBasicMaterial({ color: 0xffb350 });

/**
 * A broad lit edge of the character's own, on top of the thin one every body gets: for the two hulks
 * that hunt in unlit rooms and would otherwise be a hole in a dark floor.
 */
function edgeLight(material: MeshLambertMaterial, colour: number): void {
  const patched = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  const uniform = { value: new Color(colour) };
  material.onBeforeCompile = (shader, renderer) => {
    patched(shader, renderer);
    shader.uniforms['uKfEdge'] = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uKfEdge;')
      .replace('#include <opaque_fragment>', 'outgoingLight += uKfEdge * smoothstep( 0.34, 0.82, 1.0 - abs( normal.z ) );\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `${key}-edge`;
}

/** `metalGlint`: watchmen keep a catch of light on their armour. */
export function dressCharacter(root: Object3D, patcher: LightMaterialPatcher, metalGlint = false, edge?: number): CharacterMaterials {
  const flash = { value: 0 };
  // Culling is off on every mesh: skinned bounds do not follow the animation.
  // Untextured parts (the bell, the sledge) carry their colour in the material instead.
  // One per kind of mesh, too: a material on both body and prop has its program looked up at every switch.
  const byTexture = new Map<string, MeshLambertMaterial>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const source = node.material as MeshStandardMaterial;
    node.frustumCulled = false;
    if (source.name === 'glass') {
      node.material = flameGlass;
      return;
    }
    const skinned = node instanceof SkinnedMesh;
    const look = `${skinned}/${source.map?.uuid ?? source.color.getHex()}`;
    let material = byTexture.get(look);
    if (!material) {
      material = new MeshLambertMaterial({ map: source.map, color: source.color, side: source.side });
      material.userData.kfBase = material.color.clone();
      material.userData.kfFlash = flash;
      material.userData.kfGlint = metalGlint;
      patcher.patch(material, 'character');
      if (edge !== undefined) edgeLight(material, edge);
      byTexture.set(look, material);
    }
    node.material = material;
    node.castShadow = true;
    if (!skinned) node.customDepthMaterial = rigidShadow;
    node.receiveShadow = false;
  });
  return { all: [...byTexture.values()], flash };
}

export const disposeMaterials = (materials: readonly Material[]): void => {
  for (const material of materials) material.dispose();
};
