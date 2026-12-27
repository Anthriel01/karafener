/** A figure cut out of black leather with a lamp behind it: flat dark, its edge lit. */
import { BackSide, Color, Mesh, MeshBasicMaterial, SkinnedMesh, type Object3D } from 'three';
import type { CharacterMaterials } from './materials';

const RIM_M = 0.028;
const HURT = new Color(0xfff1d8);

export function dressShadow(root: Object3D, rim: number): CharacterMaterials & { rimColour: (flash: number) => void } {
  const flash = { value: 0 };
  const body = new MeshBasicMaterial({ color: 0x050404 });
  const edge = new MeshBasicMaterial({ color: rim, side: BackSide });
  // The shell is the same mesh pushed outwards in view space: only its far side shows, as a rim.
  edge.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  mvPosition.xyz += normalize( normalMatrix * objectNormal ) * ${RIM_M.toFixed(3)};
  gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  const meshes: Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  for (const mesh of meshes) {
    mesh.material = body;
    mesh.frustumCulled = false;
    if (!(mesh instanceof SkinnedMesh)) continue;
    const shell = new SkinnedMesh(mesh.geometry, edge);
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.boundingSphere = mesh.boundingSphere;
    shell.position.copy(mesh.position);
    shell.quaternion.copy(mesh.quaternion);
    shell.scale.copy(mesh.scale);
    shell.frustumCulled = false;
    mesh.parent!.add(shell);
  }
  const base = new Color(rim);
  return {
    all: [],
    flash,
    rimColour: (amount) => void edge.color.copy(base).lerp(HURT, Math.min(1, amount)),
  };
}
