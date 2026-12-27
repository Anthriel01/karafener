import { Object3D } from 'three';

const plain = Object3D.prototype.updateMatrixWorld;

function visit(object: Object3D, force: boolean): void {
  if (!object.visible) {
    // Caught up on when it is shown again.
    if (force) object.matrixWorldNeedsUpdate = true;
    return;
  }
  // Skinned meshes, cameras and the like have more to do than their own matrix.
  if (object.updateMatrixWorld !== plain) return object.updateMatrixWorld(force);
  if (object.matrixAutoUpdate) object.updateMatrix();
  if (object.matrixWorldNeedsUpdate || force) {
    if (object.parent) object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix);
    else object.matrixWorld.copy(object.matrix);
    object.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (const child of object.children) visit(child, force);
}

/**
 * Most of the scene is pooled effects and spare silhouettes waiting for their turn; three recomputes
 * their matrices every frame all the same. This leaves hidden branches out until they are shown.
 */
export function skipHiddenMatrices(scene: Object3D): void {
  scene.updateMatrixWorld = (force = false) => {
    if (scene.matrixAutoUpdate) scene.updateMatrix();
    if (scene.matrixWorldNeedsUpdate || force) {
      scene.matrixWorld.copy(scene.matrix);
      scene.matrixWorldNeedsUpdate = false;
      force = true;
    }
    for (const child of scene.children) visit(child, force);
  };
}
