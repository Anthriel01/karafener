/** Who stands where on screen: the character layer, seen only as far as effects need it. */
import type { Object3D } from 'three';

export interface Figure {
  readonly root: Object3D;
  readonly model: Object3D;
}

export interface Figures {
  viewOf(id: number): Figure | undefined;
}
