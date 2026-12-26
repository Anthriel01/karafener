/** Orthographic isometric camera: fixed yaw and pitch, follows a ground point. */
import * as THREE from 'three';
import { DEG2RAD } from '../core/angle';
import type { PresentationBalance } from '../sim/contracts/balance';
import type { Vec2 } from '../sim/contracts/types';

const DISTANCE = 40;

export class IsoCamera {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly offset: THREE.Vector3;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(private readonly config: PresentationBalance) {
    const yaw = config.cameraYawDeg * DEG2RAD;
    const pitch = config.cameraPitchDeg * DEG2RAD;
    this.offset = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ).multiplyScalar(DISTANCE);
  }

  resize(width: number, height: number): void {
    const halfH = this.config.cameraViewHeight / 2;
    const halfW = halfH * (width / Math.max(1, height));
    Object.assign(this.camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    this.camera.updateProjectionMatrix();
  }

  follow(target: Readonly<Vec2>, height: number): void {
    const look = new THREE.Vector3(target.x, height, target.z);
    this.camera.position.copy(look).add(this.offset);
    this.camera.lookAt(look);
    this.camera.updateMatrixWorld();
  }

  /** Normalised device coordinates → point on the y = `height` plane. */
  unproject(ndcX: number, ndcY: number, height: number): Vec2 {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    this.ground.constant = -height;
    const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit ? { x: hit.x, z: hit.z } : { x: 0, z: 0 };
  }
}
