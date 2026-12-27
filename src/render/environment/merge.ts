import { type BufferGeometry, Color, Matrix4, Mesh, type InstancedMesh, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Fold the many one-off props into a few static draws. Keep repeated deck boards and animated pieces instanced. */
export function mergeScenery(instances: InstancedMesh[], materialOf: (asset: string) => Material): Mesh[] {
  const groups = new Map<string, InstancedMesh[]>();
  const meshes: Mesh[] = [];
  for (const mesh of instances) {
    if (mesh.count > 16 || ['banner', 'rope', 'skiff', 'ship', 'pipe', 'scroll', 'window', 'vine'].includes(mesh.name)) continue;
    const key = [(mesh.material as Material).id, mesh.renderOrder, mesh.castShadow, !!mesh.geometry.getAttribute('uv')].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(mesh);
  }
  const transform = new Matrix4(), shade = new Color();
  for (const batch of groups.values()) {
    if (batch.length < 2) continue;
    const source = batch[0]!;
    const geometries: BufferGeometry[] = [];
    for (const mesh of batch) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, transform);
        mesh.getColorAt(i, shade);
        const geo = mesh.geometry.clone().applyMatrix4(transform);
        const colors = geo.getAttribute('color');
        for (let j = 0; j < colors.count; j++) {
          colors.setXYZ(j, colors.getX(j) * shade.r, colors.getY(j) * shade.g, colors.getZ(j) * shade.b);
        }
        geometries.push(geo);
      }
    }
    const geometry = mergeGeometries(geometries);
    geometries.forEach(g => g.dispose());
    if (!geometry) continue;
    const merged = new Mesh(geometry, materialOf(source.name));
    merged.name = 'scenery/' + source.name;
    merged.renderOrder = source.renderOrder;
    merged.castShadow = source.castShadow;
    merged.receiveShadow = true;
    for (const m of batch) m.removeFromParent();
    meshes.push(merged);
  }
  return meshes;
}
