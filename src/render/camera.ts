/**
 * Orthographic isometric camera: fixed yaw and pitch. It glides after the hero, leans a little
 * towards the aim, shakes briefly on heavy blows and frames 16:9 to 21:9 without cropping.
 */
import * as THREE from 'three';
import { DEG2RAD } from '../core/angle';
import type { PresentationBalance } from '../sim/contracts/balance';
import type { Vec2 } from '../sim/contracts/types';

const DISTANCE = 40;
const DESIGN_ASPECT = 16 / 9;
const LEAD = 0.16;
const MAX_LEAD_M = 1.7;
const FOLLOW_MS = 120;
const LEAD_MS = 260;
/** Entering a room: a beat on the way out, then the glide back to the hero. */
const INTRO_HOLD_MS = 250;
const INTRO_MS = 1200;

export class IsoCamera {
  /** The camera that draws (includes shake). */
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  /** Same view without shake: the cursor maps through this one, so aim never trembles. */
  private readonly steady = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  /** Unit vector the camera looks along. */
  readonly forward = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly lead = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private shakeAmount = 0;
  private time = 0;
  private placed = false;
  private readonly introFrom = new THREE.Vector3();
  private introMs = INTRO_MS;

  constructor(private readonly config: PresentationBalance) {
    const yaw = config.cameraYawDeg * DEG2RAD;
    const pitch = config.cameraPitchDeg * DEG2RAD;
    this.offset
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(DISTANCE);
    this.forward.copy(this.offset).normalize().negate();
  }

  resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    const base = this.config.cameraViewHeight / 2;
    // Narrower than 16:9 keeps the width, wider keeps the height.
    const halfH = aspect < DESIGN_ASPECT ? (base * DESIGN_ASPECT) / aspect : base;
    const halfW = halfH * aspect;
    for (const camera of [this.camera, this.steady]) {
      Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
      camera.updateProjectionMatrix();
    }
  }

  /** Jump instead of gliding on the next follow (new level). */
  snap(): void {
    this.placed = false;
    this.shakeAmount = 0;
    this.introMs = INTRO_MS;
  }

  /** Start the view on `point` and glide to the hero. */
  glideFrom(point: Readonly<Vec2>, height: number): void {
    this.introFrom.set(point.x, height + 0.55, point.z);
    this.introMs = 0;
  }

  get gliding(): boolean {
    return this.introMs < INTRO_MS;
  }

  skipGlide(): void {
    this.introMs = INTRO_MS;
  }

  shake(metres: number): void {
    this.shakeAmount = Math.min(0.3, Math.max(this.shakeAmount, metres));
  }

  follow(target: Readonly<Vec2>, aim: Readonly<Vec2>, height: number, dtMs: number): void {
    let lx = (aim.x - target.x) * LEAD;
    let lz = (aim.z - target.z) * LEAD;
    const length = Math.hypot(lx, lz);
    if (length > MAX_LEAD_M) {
      lx *= MAX_LEAD_M / length;
      lz *= MAX_LEAD_M / length;
    }
    const jump = !this.placed || Math.hypot(target.x - this.look.x, target.z - this.look.z) > 8;
    const k = jump ? 1 : 1 - Math.exp(-dtMs / FOLLOW_MS);
    const kl = jump ? 1 : 1 - Math.exp(-dtMs / LEAD_MS);
    this.lead.x += (lx - this.lead.x) * kl;
    this.lead.y += (lz - this.lead.y) * kl;
    this.look.x += (target.x - this.look.x) * k;
    this.look.y += (height + 0.55 - this.look.y) * k;
    this.look.z += (target.z - this.look.z) * k;
    this.placed = true;

    this.focus.set(this.look.x + this.lead.x, this.look.y, this.look.z + this.lead.y);
    if (this.gliding) {
      this.introMs += dtMs;
      const t = Math.min(1, Math.max(0, (this.introMs - INTRO_HOLD_MS) / (INTRO_MS - INTRO_HOLD_MS)));
      this.focus.lerpVectors(this.introFrom, this.focus, t * t * (3 - 2 * t));
    }
    this.place(this.steady, this.focus);
    this.time += dtMs / 1000;
    this.shakeAmount *= Math.exp(-dtMs / 85);
    this.right.setFromMatrixColumn(this.steady.matrixWorld, 0);
    this.up.setFromMatrixColumn(this.steady.matrixWorld, 1);
    this.focus
      .addScaledVector(this.right, Math.sin(this.time * 71) * this.shakeAmount)
      .addScaledVector(this.up, Math.sin(this.time * 93 + 1.7) * this.shakeAmount * 0.7);
    this.place(this.camera, this.focus);
  }

  /** Ground point the view is centred on. */
  get centre(): Vec2 {
    return { x: this.look.x + this.lead.x, z: this.look.z + this.lead.y };
  }

  /** Normalised device coordinates → point on the y = `height` plane. */
  unproject(ndcX: number, ndcY: number, height: number): Vec2 {
    this.raycaster.setFromCamera(this.ndc.set(ndcX, ndcY), this.steady);
    this.ground.constant = -height;
    const hit = this.raycaster.ray.intersectPlane(this.ground, this.hit);
    return hit ? { x: hit.x, z: hit.z } : { x: 0, z: 0 };
  }

  private place(camera: THREE.OrthographicCamera, look: THREE.Vector3): void {
    camera.position.copy(look).add(this.offset);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
}
