/**
 * The hero's lantern: hangs from the off hand (from the belt while the bow is drawn) as a damped
 * pendulum. The glass glows with the carried embers and each ember is a bead inside it.
 */
import {
  AdditiveBlending,
  type CanvasTexture,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import type { LightMaterialPatcher } from '../contracts';
import { glowTexture } from '../vfx/textures';

const SCALE = 0.27;
const MAX_BEADS = 6;
/** Towards the fixed isometric camera: nudging the halo there keeps the floor from slicing it. */
const TOWARDS_CAMERA = new Vector3(0.579, 0.574, 0.579).multiplyScalar(0.35);
const GLASS_DIM = new Vector3(0.16, 0.09, 0.04);
const GLASS_LIT = new Vector3(1.55, 0.95, 0.36);

/** A plain lit lantern for the world: the one the boss throws, and where it lies burning. */
export function createLanternProp(template: Object3D, patcher: LightMaterialPatcher): Object3D {
  const prop = new Group();
  const model = template.clone(true);
  const frame = new MeshLambertMaterial();
  const glass = new MeshBasicMaterial({ color: 0xffbd5c });
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const source = node.material as MeshStandardMaterial;
    if (source.name === 'glass') node.material = glass;
    else {
      frame.map = source.map;
      node.material = frame;
    }
  });
  patcher.patch(frame, 'character');
  model.scale.multiplyScalar(SCALE * 1.3);
  // The model hangs from its handle; centre it on the glass.
  model.position.y = 0.3;
  prop.add(model);
  return prop;
}

export class Lantern {
  readonly root = new Group();
  private readonly swing = new Group();
  private readonly glass = new MeshBasicMaterial({ color: 0x281708 });
  private readonly frame: MeshLambertMaterial;
  private readonly halo: Sprite;
  private readonly haloMaterial: SpriteMaterial;
  private readonly beads: Mesh[] = [];
  private readonly beadMaterial = new MeshBasicMaterial({ color: 0xfff0c4 });
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private readonly acceleration = new Vector3();
  private tiltX = 0;
  private tiltZ = 0;
  private spinX = 0;
  private spinZ = 0;
  private readonly world = new Vector3();
  private glow = 0;
  private time = 0;
  private placed = false;

  constructor(template: Object3D, patcher: LightMaterialPatcher, texture: CanvasTexture = glowTexture()) {
    const model = template.clone(true);
    this.frame = new MeshLambertMaterial();
    model.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const source = node.material as MeshStandardMaterial;
      if (source.name === 'glass') node.material = this.glass;
      else {
        this.frame.map = source.map;
        node.material = this.frame;
      }
    });
    patcher.patch(this.frame, 'character');
    model.scale.multiplyScalar(SCALE);
    this.swing.add(model);

    const bead = new IcosahedronGeometry(0.022, 0);
    for (let i = 0; i < MAX_BEADS; i++) {
      const mesh = new Mesh(bead, this.beadMaterial);
      mesh.renderOrder = 5;
      this.beads.push(mesh);
      this.swing.add(mesh);
    }
    this.haloMaterial = new SpriteMaterial({ map: texture, color: 0xffa53c, blending: AdditiveBlending, depthWrite: false });
    this.halo = new Sprite(this.haloMaterial);
    this.halo.position.y = -0.25;
    this.swing.add(this.halo);
    this.root.add(this.swing);
  }

  /** World position of the flame. */
  flame(out: Vector3): Vector3 {
    return this.swing.localToWorld(out.set(0, -0.25, 0));
  }

  snap(): void {
    this.placed = false;
  }

  update(anchor: Vector3, facing: number, embers: number, exposed: boolean, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    if (!this.placed) {
      this.position.copy(anchor);
      this.velocity.set(0, 0, 0);
      this.placed = true;
    }
    if (dt > 0) {
      this.acceleration.copy(anchor).sub(this.position).divideScalar(dt);
      const vx = this.acceleration.x;
      const vz = this.acceleration.z;
      this.acceleration.sub(this.velocity).divideScalar(dt);
      this.velocity.set(vx, 0, vz);
      // Pendulum: the hanger's acceleration pushes the body the other way; gravity and drag restore it.
      const push = 0.11;
      const ax = Math.max(-40, Math.min(40, this.acceleration.x));
      const az = Math.max(-40, Math.min(40, this.acceleration.z));
      this.spinZ += (ax * push - this.tiltZ * 60 - this.spinZ * 6) * dt;
      this.spinX += (-az * push - this.tiltX * 60 - this.spinX * 6) * dt;
      this.tiltZ = Math.max(-0.6, Math.min(0.6, this.tiltZ + this.spinZ * dt));
      this.tiltX = Math.max(-0.6, Math.min(0.6, this.tiltX + this.spinX * dt));
    }
    this.position.copy(anchor);
    this.root.position.copy(anchor);
    this.swing.rotation.set(this.tiltX, 0, this.tiltZ);
    this.swing.children[0]!.rotation.y = facing;

    this.time += dt;
    this.glow += (Math.min(1, embers / 3) - this.glow) * Math.min(1, dt * 6);
    const flicker = exposed ? 1 + Math.sin(this.time * 17) * 0.09 + Math.sin(this.time * 31) * 0.06 : 1 + Math.sin(this.time * 9) * 0.03;
    const k = this.glow * flicker;
    this.glass.color.setRGB(
      GLASS_DIM.x + (GLASS_LIT.x - GLASS_DIM.x) * k,
      GLASS_DIM.y + (GLASS_LIT.y - GLASS_DIM.y) * k,
      GLASS_DIM.z + (GLASS_LIT.z - GLASS_DIM.z) * k,
    );
    this.halo.position.copy(TOWARDS_CAMERA);
    this.swing.worldToLocal(this.halo.position.add(this.swing.getWorldPosition(this.world)));
    this.halo.position.y -= 0.25;
    this.haloMaterial.opacity = 0.08 + 0.34 * k;
    // Small and soft: a wide additive halo in front of the bearer reads as a glowing ghost.
    const size = 0.25 + 0.45 * k + (exposed ? 0.25 : 0);
    this.halo.scale.set(size, size, 1);
    this.beads.forEach((bead, i) => {
      bead.visible = i < embers;
      const at = this.time * 1.7 + (i * Math.PI * 2) / Math.max(1, embers);
      // Beads circle just outside the glass so the count reads from above.
      bead.position.set(Math.cos(at) * 0.13, -0.26 + Math.sin(at * 2) * 0.035, Math.sin(at) * 0.13);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.glass.dispose();
    this.frame.dispose();
    this.haloMaterial.dispose();
    this.beadMaterial.dispose();
    this.beads[0]?.geometry.dispose();
  }
}
