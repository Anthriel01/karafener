/** Animation clips as per-bone interpolants that sample straight into a Pose. */
import type { AnimationClip, Interpolant, Object3D } from 'three';
import { createPose, type Pose } from './pose';

export interface Rig {
  readonly names: readonly string[];
  /** Index of each bone's parent, -1 for the top. */
  readonly parents: Int16Array;
  readonly rest: Pose;
  index(name: string): number;
}

/** Bones below (and including) the node called `root`, parents before children. */
export function readRig(scene: Object3D): Rig {
  const top = scene.getObjectByName('root');
  if (!top) throw new Error('animation rig has no "root" bone');
  const bones: Object3D[] = [];
  top.traverse((node) => bones.push(node));
  const rest = createPose(bones.length);
  const parents = new Int16Array(bones.length);
  bones.forEach((bone, i) => {
    bone.quaternion.toArray(rest.q, i * 4);
    parents[i] = bone.parent ? bones.indexOf(bone.parent) : -1;
    if (bone.name === 'hips') bone.position.toArray(rest.hips);
  });
  const names = bones.map((b) => b.name);
  return { names, parents, rest, index: (name) => names.indexOf(name) };
}

interface Clip {
  readonly duration: number;
  readonly rotations: readonly (Interpolant | null)[];
  readonly hips: Interpolant | null;
}

export class ClipLibrary {
  private readonly clips = new Map<string, Clip>();

  constructor(
    readonly rig: Rig,
    animations: readonly AnimationClip[],
  ) {
    for (const animation of animations) {
      const rotations: (Interpolant | null)[] = rig.names.map(() => null);
      let hips: Interpolant | null = null;
      for (const track of animation.tracks) {
        const [bone = '', property] = track.name.split('.');
        const interpolant = (track as unknown as { createInterpolant(): Interpolant }).createInterpolant();
        const i = rig.index(bone);
        if (i < 0) continue;
        if (property === 'quaternion') rotations[i] = interpolant;
        else if (property === 'position' && bone === 'hips') hips = interpolant;
      }
      this.clips.set(animation.name, { duration: animation.duration, rotations, hips });
    }
  }

  has(name: string): boolean {
    return this.clips.has(name);
  }

  duration(name: string): number {
    return this.clips.get(name)?.duration ?? 1;
  }

  /** Writes the pose at `time` seconds (clamped) into `out`; unknown clips give the rest pose. */
  sample(name: string, time: number, out: Pose): void {
    const clip = this.clips.get(name);
    const rest = this.rig.rest;
    out.q.set(rest.q);
    out.hips.set(rest.hips);
    if (!clip) return;
    const t = Math.min(Math.max(time, 0), clip.duration);
    for (let bone = 0; bone < clip.rotations.length; bone++) {
      const interpolant = clip.rotations[bone];
      if (!interpolant) continue;
      const value = interpolant.evaluate(t) as ArrayLike<number>;
      const at = bone * 4;
      out.q[at] = value[0]!;
      out.q[at + 1] = value[1]!;
      out.q[at + 2] = value[2]!;
      out.q[at + 3] = value[3]!;
    }
    if (clip.hips) {
      const value = clip.hips.evaluate(t) as ArrayLike<number>;
      out.hips[0] = value[0]!;
      out.hips[1] = value[1]!;
      out.hips[2] = value[2]!;
    }
  }
}
