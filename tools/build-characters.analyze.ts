/**
 * Measures the clips instead of guessing: stride speed and cycle phase of locomotion clips from the
 * planted toes, and apex / contact / follow-through of swings from the weapon-tip velocity.
 * All distances are in model units; the renderer multiplies by the character's scale.
 */
import type { Animation, Node } from '@gltf-transform/core';
import * as THREE from 'three';

const SAMPLES = 240;
const clean = (name: string): string => name.replace(/\./g, '');

export function buildRig(nodes: readonly Node[]): THREE.Object3D {
  const root = new THREE.Object3D();
  const make = (node: Node): THREE.Object3D => {
    const object = new THREE.Object3D();
    object.name = clean(node.getName());
    object.position.fromArray(node.getTranslation());
    object.quaternion.fromArray(node.getRotation());
    object.scale.fromArray(node.getScale());
    for (const child of node.listChildren()) if (!child.getMesh()) object.add(make(child));
    return object;
  };
  for (const node of nodes) root.add(make(node));
  return root;
}

export function toClip(animation: Animation): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const channel of animation.listChannels()) {
    const sampler = channel.getSampler();
    const node = channel.getTargetNode();
    const path = channel.getTargetPath();
    if (!sampler || !node || !path) continue;
    const times = Array.from(sampler.getInput()!.getArray()!);
    const output = sampler.getOutput()!;
    const values: number[] = [];
    const element: number[] = [];
    for (let i = 0; i < output.getCount(); i++) values.push(...output.getElement(i, element));
    if (path === 'rotation') tracks.push(new THREE.QuaternionKeyframeTrack(`${clean(node.getName())}.quaternion`, times, values));
    else if (path === 'translation') tracks.push(new THREE.VectorKeyframeTrack(`${clean(node.getName())}.position`, times, values));
  }
  return new THREE.AnimationClip(animation.getName(), -1, tracks);
}

type Samples = Record<string, THREE.Vector3[]>;

/** World positions of the named points over one cycle. `tips` are offsets in a bone's local space. */
function sample(rig: THREE.Object3D, clip: THREE.AnimationClip, names: string[], tips: Record<string, [string, THREE.Vector3]>): Samples {
  const mixer = new THREE.AnimationMixer(rig);
  mixer.clipAction(clip).play();
  const out: Samples = {};
  for (const name of [...names, ...Object.keys(tips)]) out[name] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    mixer.setTime((i / SAMPLES) * clip.duration * 0.99999);
    rig.updateMatrixWorld(true);
    for (const name of names) out[name]!.push(rig.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()));
    for (const [key, [bone, offset]] of Object.entries(tips)) {
      out[key]!.push(rig.getObjectByName(bone)!.localToWorld(offset.clone()));
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(rig);
  return out;
}

export interface Stride {
  /** Model units per second the planted foot travels. */
  speed: number;
  /** 0..1 position in the clip where the left foot lands in front. */
  phase: number;
}

export function measureStride(rig: THREE.Object3D, clip: THREE.AnimationClip): Stride {
  const s = sample(rig, clip, ['toesl', 'toesr'], {});
  const dt = clip.duration / SAMPLES;
  // Speed of each foot while it is down and actually travelling. Clips plant a foot and leave it
  // still for part of the stance; averaging those frames in makes the body outrun its feet.
  const travel: number[] = [];
  for (const points of [s.toesl!, s.toesr!]) {
    const heights = points.map((p) => p.y);
    const low = Math.min(...heights);
    const limit = low + Math.max(0.02, (Math.max(...heights) - low) * 0.2);
    const planted: number[] = [];
    for (let i = 1; i < points.length; i++) {
      if (points[i]!.y >= limit) continue;
      planted.push(Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z) / dt);
    }
    const fastest = Math.max(0, ...planted);
    travel.push(...planted.filter((v) => v > fastest * 0.35));
  }
  travel.sort((a, b) => a - b);
  const speed = travel[Math.floor(travel.length / 2)] ?? 0;
  const left = s.toesl!;
  let front = 0;
  for (let i = 1; i < SAMPLES; i++) if (left[i]!.z > left[front]!.z) front = i;
  return { speed: round(speed), phase: round(front / SAMPLES) };
}

export interface Swing {
  /** Farthest wind-back before the strike, 0..1. */
  apex: number;
  /** Where the blow lands, 0..1. */
  contact: number;
  /** Where the follow-through ends, 0..1. */
  follow: number;
}

/** The weapon tip that moves fastest decides; right hand carries the blade on every rig here. */
export function measureSwing(rig: THREE.Object3D, clip: THREE.AnimationClip): Swing {
  const s = sample(rig, clip, ['chest'], {
    right: ['handslotr', new THREE.Vector3(0, 0.8, 0)],
    left: ['handslotl', new THREE.Vector3(0, 0.3, 0)],
  });
  const speedOf = (points: THREE.Vector3[]): number[] =>
    points.map((_, i) => (i < 2 || i > SAMPLES - 2 ? 0 : points[i + 2]!.distanceTo(points[i - 2]!)));
  const right = speedOf(s.right!);
  const left = speedOf(s.left!);
  const speeds = Math.max(...right) >= Math.max(...left) * 0.8 ? right : left;
  const tip = speeds === right ? s.right! : s.left!;
  let peak = 0;
  for (let i = 1; i <= SAMPLES; i++) if (speeds[i]! > speeds[peak]!) peak = i;
  // The blow lands just after top speed, while the tip is still far in front.
  let contact = peak;
  // A thrust lands at full extension; a slash while the tip is still moving fast.
  const thrust = clip.name.includes('Stab');
  for (let i = peak; i <= Math.min(SAMPLES, peak + SAMPLES * (thrust ? 0.2 : 0.1)); i++) {
    if (!thrust && speeds[i]! < speeds[peak]! * 0.45) break;
    if (tip[i]!.z >= tip[contact]!.z) contact = i;
  }
  let apex = peak;
  while (apex > 0 && speeds[apex]! > speeds[peak]! * 0.15) apex--;
  let follow = contact;
  // The arc is over once the tip has all but stopped; cutting it sooner hides the sweep.
  while (follow < SAMPLES && speeds[follow]! > speeds[peak]! * 0.09) follow++;
  return { apex: round(apex / SAMPLES), contact: round(contact / SAMPLES), follow: round(follow / SAMPLES) };
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
