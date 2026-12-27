import { Group, Object3D, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { skipHiddenMatrices } from '../src/render/matrices';

function build() {
  const scene = new Scene();
  const parent = new Group();
  const child = new Object3D();
  const still = new Object3D();
  still.matrixAutoUpdate = false;
  still.matrix.makeTranslation(0, 1, 0);
  scene.add(parent);
  parent.add(child);
  child.add(still);
  return { scene, parent, child, still };
}

describe('hidden branches', () => {
  it('stand where three would put them once they are shown', () => {
    const ours = build();
    const theirs = build();
    skipHiddenMatrices(ours.scene);
    const steps: ((s: ReturnType<typeof build>) => void)[] = [
      () => {},
      (s) => (s.child.visible = false),
      (s) => s.parent.position.set(3, 0, 2),
      (s) => s.child.position.set(0, 0, 5),
      () => {},
      (s) => (s.child.visible = true),
      (s) => (s.parent.rotation.y = 1),
    ];
    for (const step of steps) {
      for (const s of [ours, theirs]) {
        step(s);
        s.scene.updateMatrixWorld();
      }
      if (!ours.child.visible) continue;
      for (const key of ['parent', 'child', 'still'] as const) {
        expect(ours[key].matrixWorld.elements).toEqual(theirs[key].matrixWorld.elements);
      }
    }
  });
});
