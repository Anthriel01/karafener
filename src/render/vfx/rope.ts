/**
 * Lamps hung on a rope. The coil itself is the environment's; here it catches a glint when a thief
 * comes near, shows the whole cut line within reach, and once cut the lantern drops and lies dead.
 */
import {
  Box3,
  Group,
  Mesh,
  MeshBasicMaterial,
  type ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { heightAt } from '../../sim/world/terrain';
import type { WorldView } from '../../sim/contracts/view';
import { decal, decalMaterial, DECAL_Y } from './ground';
import { Ribbon } from './ribbon';
import type { Scenery } from './scenery';

const POOL = 4;
/** The glint starts here; the whole line shows within the sim's reach. */
const NOTICE_M = 3.4;
const LOOP = 25;
const FALL_MS = 340;
const BONE = 0xfff0cc;
/** Half extents of the coil mesh, its own units. */
const COIL_X = 0.62;
const COIL_Z = 0.5;

const BLOT = `
uniform float uAlpha;
void main() {
  float turn = atan(vLocal.x, vLocal.y);
  float edge = 0.78 + 0.13 * sin(turn * 5.0) + 0.08 * sin(turn * 11.0 + 1.7);
  float alpha = (1.0 - smoothstep(edge - 0.16, edge, length(vLocal))) * uAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(0.006, 0.012, 0.014, alpha);
  #include <colorspace_fragment>
}
`;

interface Fallen {
  id: string;
  age: number;
  landed: boolean;
  group: Group;
  glass: MeshBasicMaterial[];
  coil: Mesh;
  blot: Mesh;
  blotAlpha: { value: number };
  from: Vector3;
  to: Vector3;
}

export class RopeLamps {
  readonly root = new Group();
  private readonly glints = Array.from({ length: POOL }, () => {
    const loop = new Ribbon(LOOP, BONE, false);
    const mark = new Ribbon(5, BONE, false);
    loop.mesh.renderOrder = mark.mesh.renderOrder = 18;
    // An affordance, not a thing in the room: the post must not swallow it.
    (loop.mesh.material as ShaderMaterial).depthTest = (mark.mesh.material as ShaderMaterial).depthTest = false;
    return { loop, mark };
  });
  private readonly fallen: Fallen[] = [];
  private readonly box = new Box3();
  private readonly at = new Vector3();
  private time = 0;
  private version = -1;

  constructor(
    lanternProp: Object3D,
    private readonly burst: (at: Vector3, count: number, speed: number) => void,
  ) {
    for (const { loop, mark } of this.glints) this.root.add(loop.mesh, mark.mesh);
    for (let i = 0; i < POOL; i++) {
      const group = new Group();
      const prop = lanternProp.clone(true);
      const glass: MeshBasicMaterial[] = [];
      prop.traverse((node) => {
        if (node instanceof Mesh && node.material instanceof MeshBasicMaterial) {
          node.material = node.material.clone();
          glass.push(node.material as MeshBasicMaterial);
        }
      });
      prop.scale.setScalar(1.75);
      group.add(prop);
      const coil = new Mesh();
      const blotAlpha = { value: 0 };
      const blot = decal(decalMaterial(BLOT, { uAlpha: blotAlpha }), 2);
      group.visible = coil.visible = false;
      this.fallen.push({ id: '', age: 0, landed: false, group, glass, coil, blot, blotAlpha, from: new Vector3(), to: new Vector3() });
      this.root.add(group, coil, blot);
    }
  }

  /** A rope was cut: the lantern starts to drop. */
  cut(lampId: string, view: WorldView, scenery: Scenery): void {
    this.drop(lampId, view, scenery, 0);
  }

  clear(): void {
    for (const slot of this.fallen) {
      slot.id = '';
      slot.group.visible = slot.coil.visible = slot.blot.visible = false;
    }
    for (const { loop, mark } of this.glints) loop.mesh.visible = mark.mesh.visible = false;
  }

  update(view: WorldView, scenery: Scenery, forward: Vector3, dtMs: number): void {
    this.time += dtMs / 1000;
    if (scenery.version !== this.version) {
      this.version = scenery.version;
      this.clear();
    }
    let used = 0;
    const player = view.player;
    for (const lamp of view.lamps) {
      if (!lamp.rope) continue;
      const glass = scenery.get(`lampGlass/${lamp.id}`) ?? scenery.get(`lanternGlass/${lamp.id}`);
      if (glass) glass.visible = !lamp.cut;
      if (lamp.cut) {
        if (!this.fallen.some((f) => f.id === lamp.id)) this.drop(lamp.id, view, scenery, FALL_MS);
        continue;
      }
      const stale = this.fallen.find((f) => f.id === lamp.id);
      if (stale) {
        stale.id = '';
        stale.group.visible = stale.coil.visible = stale.blot.visible = false;
      }
      const coil = scenery.get(`rope/${lamp.id}`);
      const glint = this.glints[used];
      const away = Math.hypot(lamp.pos.x - player.pos.x, lamp.pos.z - player.pos.z);
      if (!coil || !glint || !player.alive || away > NOTICE_M) continue;
      used++;
      const reach = away <= 1.2 + 0.05;
      this.outline(coil, glint.loop, forward, reach, 1 - Math.max(0, away - 1.2) / (NOTICE_M - 1.2));
      glint.mark.mesh.visible = reach;
      if (reach) this.stroke(coil, glint.mark, forward);
    }
    for (let i = used; i < POOL; i++) this.glints[i]!.loop.mesh.visible = this.glints[i]!.mark.mesh.visible = false;
    this.fall(dtMs);
  }

  /** A bright line runs round the coil; within reach it closes. */
  private outline(coil: Object3D, ribbon: Ribbon, forward: Vector3, reach: boolean, near: number): void {
    coil.updateWorldMatrix(true, false);
    ribbon.points.forEach((p, i) => {
      const t = (i / (LOOP - 1)) * Math.PI * 2;
      p.set(Math.cos(t) * COIL_X, 0.05, Math.sin(t) * COIL_Z).applyMatrix4(coil.matrixWorld);
    });
    const u = ribbon.uniforms;
    u.uHead.value = reach ? 1 : 0.25 + ((this.time * 0.7) % 1.15);
    u.uTail.value = reach ? 4 : 0.75;
    u.uAlpha.value = reach ? 0.92 + 0.08 * Math.sin(this.time * 7) : 0.35 + 0.65 * near;
    ribbon.mesh.visible = true;
    ribbon.commit(reach ? 0.07 : 0.055, forward, 0);
  }

  /** Where the blade goes: one short slant across the top of the coil. */
  private stroke(coil: Object3D, ribbon: Ribbon, forward: Vector3): void {
    this.box.setFromObject(coil).getCenter(this.at);
    ribbon.points.forEach((p, i) => {
      const t = i / (ribbon.points.length - 1) - 0.5;
      p.set(this.at.x + t * 0.66, this.at.y + t * 0.52, this.at.z - t * 0.66);
    });
    ribbon.uniforms.uHead.value = 1;
    ribbon.uniforms.uTail.value = 4;
    ribbon.uniforms.uAlpha.value = 1;
    ribbon.commit(0.085, forward, 0.9);
  }

  private drop(lampId: string, view: WorldView, scenery: Scenery, age: number): void {
    const lamp = view.lamps.find((l) => l.id === lampId);
    const slot = this.fallen.find((f) => f.id === lampId) ?? this.fallen.find((f) => f.id === '');
    if (!lamp || !slot) return;
    const floor = heightAt(view.level, lamp.pos);
    const glass = scenery.get(`lampGlass/${lampId}`) ?? scenery.get(`lanternGlass/${lampId}`);
    if (glass) {
      glass.visible = false;
      this.box.setFromObject(glass).getCenter(slot.from);
    } else slot.from.set(lamp.pos.x, floor + 2, lamp.pos.z);
    slot.to.set(slot.from.x + 0.22, floor + 0.13, slot.from.z + 0.3);
    slot.id = lampId;
    slot.age = age;
    slot.landed = age >= FALL_MS;
    slot.group.visible = true;
    const coil = scenery.get(`rope/${lampId}`);
    if (coil instanceof Mesh) {
      slot.coil.geometry = coil.geometry;
      slot.coil.material = coil.material;
      slot.coil.scale.copy(coil.scale);
      slot.coil.position.set(slot.to.x - 0.42, floor + 0.03, slot.to.z + 0.12);
      slot.coil.rotation.set(0, 0.9, 0);
    }
    slot.blot.position.set(slot.to.x, floor + DECAL_Y, slot.to.z);
  }

  private fall(dtMs: number): void {
    for (const slot of this.fallen) {
      if (!slot.id) continue;
      slot.age += dtMs;
      const t = Math.min(1, slot.age / FALL_MS);
      const down = t * t;
      slot.group.position.lerpVectors(slot.from, slot.to, t);
      slot.group.position.y = slot.from.y + (slot.to.y - slot.from.y) * down;
      slot.group.rotation.set(0.5 * down, 1.3, 1.45 * down);
      slot.coil.visible = t >= 1 && !!slot.coil.geometry.attributes.position;
      slot.blot.visible = t >= 1;
      const after = Math.max(0, slot.age - FALL_MS);
      slot.blot.scale.setScalar(0.5 + 1.1 * Math.min(1, after / 260));
      slot.blotAlpha.value = 0.82;
      // The flame gutters on the stones for a breath, then it is just brass and soot.
      const ember = after < 700 ? (1 - after / 700) * (0.55 + 0.45 * Math.abs(Math.sin(slot.age * 0.045))) : 0;
      // A thread of red stays in the broken glass, so the eye finds it on the dark floor.
      for (const material of slot.glass) material.color.setRGB(0.3 + ember, 0.12 + ember * 0.6, 0.05 + ember * 0.2);
      if (t >= 1 && !slot.landed) {
        slot.landed = true;
        this.burst(slot.to, 14, 3.4);
      }
    }
  }

  dispose(): void {
    for (const { loop, mark } of this.glints) {
      loop.dispose();
      mark.dispose();
    }
    for (const slot of this.fallen) {
      for (const material of slot.glass) material.dispose();
      (slot.blot.material as ShaderMaterial).dispose();
    }
  }
}
