/**
 * What the hero wears (DESIGN §10, "Fener Sayfaları"), laid over the model the layer built. A look
 * changes colour only: the light bands still fall on it, the silhouette is the same, and a lantern
 * carrying three embers turns saffron whatever its glass.
 */
import { Color, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Material, type Object3D } from 'three';
import type { LightMaterialPatcher } from '../contracts';
import type { CharacterView } from './CharacterView';
import type { Ghost } from './ghosts';

export interface WornColors {
  cloak?: number;
  glass?: number;
  dagger?: number;
  trail?: number;
}

/** Written by the app, read by whichever character layer is on screen. */
export const worn: { colors: Readonly<WornColors> } = { colors: {} };

/** Cloth brighter than this would read as "lit" while standing in the dark (linear luminance). */
const CLOTH_CEILING = 0.16;
/** Model names in hero.glb; matched loosely so a new export keeps working. */
const CLOAK = /cape|cloak|pelerin/i;
const DAGGER = /dagger|hancer/i;

const luminance = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** The meshes at or under a node whose name matches. */
function meshesNamed(root: Object3D, pattern: RegExp): Mesh[] {
  const found = new Set<Mesh>();
  root.traverse((node) => {
    if (!pattern.test(node.name)) return;
    node.traverse((child) => {
      if (child instanceof Mesh) found.add(child);
    });
  });
  return [...found];
}

export function createDresser(
  hero: CharacterView,
  lantern: Object3D,
  trail: readonly Ghost[],
  patcher: LightMaterialPatcher,
) {
  const cloak = meshesNamed(hero.model, CLOAK);
  const dagger = meshesNamed(hero.model, DAGGER);
  const own = new Map<Mesh, Material | Material[]>([...cloak, ...dagger].map((mesh) => [mesh, mesh.material]));
  const made: Material[] = [];
  const trailColor = trail[0]?.material.color.clone();
  // The lantern's model is the only unlit mesh under its swing apart from the beads; panes come first.
  let pane: MeshBasicMaterial | null = null;
  lantern.children[0]?.children[0]?.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshBasicMaterial) pane = node.material;
  });
  const tint = new Color();
  let applied: Readonly<WornColors> | null = null;

  const paint = (meshes: readonly Mesh[], color: number | undefined, cloth: boolean): void => {
    let material: MeshLambertMaterial | null = null;
    if (color !== undefined && meshes.length > 0) {
      material = new MeshLambertMaterial({ color });
      const l = luminance(material.color);
      if (cloth && l > CLOTH_CEILING) material.color.multiplyScalar(CLOTH_CEILING / l);
      // The hit flash stays on the whole body at once.
      material.userData.kfFlash = hero.materials.flash;
      patcher.patch(material, 'character');
      made.push(material);
    }
    for (const mesh of meshes) mesh.material = material ?? own.get(mesh)!;
  };

  const redress = (colors: Readonly<WornColors>): void => {
    for (const material of made.splice(0)) material.dispose();
    paint(cloak, colors.cloak, true);
    paint(dagger, colors.dagger, false);
    const soot = colors.trail ?? trailColor;
    if (soot !== undefined) for (const ghost of trail) ghost.material.color.set(soot);
  };

  return {
    /** Once per frame, after the lantern has set its own glow. `full`: the three-ember warning. */
    update(full: boolean): void {
      if (applied !== worn.colors) {
        applied = worn.colors;
        redress(applied);
      }
      const glass = applied.glass;
      if (glass === undefined || full || !pane) return;
      // Same brightness as the plain glass (it counts the embers), in the chosen hue.
      const { r, g, b } = pane.color;
      tint.set(glass);
      pane.color.copy(tint).multiplyScalar(Math.max(r, g, b) / Math.max(tint.r, tint.g, tint.b));
    },
    dispose(): void {
      for (const material of made.splice(0)) material.dispose();
    },
  };
}
