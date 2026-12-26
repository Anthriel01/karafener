/**
 * Pose maths on flat arrays, no allocation: blending, upper-body masking and inertialised
 * transitions (the difference to the previous pose decays, so nothing ever pops).
 */
export interface Pose {
  /** xyzw per bone. */
  readonly q: Float32Array;
  /** Hip translation, the only animated position. */
  readonly hips: Float32Array;
}

export const createPose = (bones: number): Pose => {
  const q = new Float32Array(bones * 4);
  for (let i = 3; i < q.length; i += 4) q[i] = 1;
  return { q, hips: new Float32Array(3) };
};

export const copyPose = (out: Pose, from: Pose): void => {
  out.q.set(from.q);
  out.hips.set(from.hips);
};

/** Writes the shortest-path normalised lerp of quaternion `a` → `b` into `out` at index `i`. */
function nlerp(out: Float32Array, i: number, a: Float32Array, b: Float32Array, t: number): void {
  const ax = a[i]!;
  const ay = a[i + 1]!;
  const az = a[i + 2]!;
  const aw = a[i + 3]!;
  const sign = ax * b[i]! + ay * b[i + 1]! + az * b[i + 2]! + aw * b[i + 3]! < 0 ? -1 : 1;
  const x = ax + (b[i]! * sign - ax) * t;
  const y = ay + (b[i + 1]! * sign - ay) * t;
  const z = az + (b[i + 2]! * sign - az) * t;
  const w = aw + (b[i + 3]! * sign - aw) * t;
  const n = 1 / (Math.hypot(x, y, z, w) || 1);
  out[i] = x * n;
  out[i + 1] = y * n;
  out[i + 2] = z * n;
  out[i + 3] = w * n;
}

/** Moves `out` towards `layer` by `weight`, per bone scaled by `mask` (1 value per bone). */
export function mixPose(out: Pose, layer: Pose, weight: number, mask: Float32Array | null = null): void {
  if (weight <= 0) return;
  const bones = out.q.length / 4;
  for (let bone = 0; bone < bones; bone++) {
    const t = Math.min(1, weight * (mask ? mask[bone]! : 1));
    if (t > 0) nlerp(out.q, bone * 4, out.q, layer.q, t);
  }
  // Hips belong to the lower body: a masked layer leaves them alone.
  if (!mask) for (let k = 0; k < 3; k++) out.hips[k] = out.hips[k]! + (layer.hips[k]! - out.hips[k]!) * Math.min(1, weight);
}

/** 1 for `from` and everything below it, 0 elsewhere. `parents[i]` is -1 for the root. */
export function descendantMask(parents: ArrayLike<number>, from: number): Float32Array {
  const mask = new Float32Array(parents.length);
  for (let i = 0; i < parents.length; i++) {
    for (let at = i; at >= 0; at = parents[at]!) {
      if (at === from) {
        mask[i] = 1;
        break;
      }
    }
  }
  return mask;
}

/** out = a ⊗ b, all xyzw at the given indices; `sign` -1 conjugates `a`. */
function multiply(out: Float32Array, o: number, a: Float32Array, i: number, b: Float32Array, j: number, sign = 1): void {
  const ax = a[i]! * sign;
  const ay = a[i + 1]! * sign;
  const az = a[i + 2]! * sign;
  const aw = a[i + 3]!;
  const bx = b[j]!;
  const by = b[j + 1]!;
  const bz = b[j + 2]!;
  const bw = b[j + 3]!;
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

const swung = new Float32Array(4);

/**
 * After an upper-body mask: the layer's torso was authored on its own hips (an archer stands side
 * on), so restore the spine's orientation in model space on top of the hips that stayed. Without
 * this an aim turns off the target by whatever the clip's hips were turned.
 */
export function keepTorsoAim(out: Pose, layer: Pose, hips: number, spine: number): void {
  multiply(swung, 0, layer.q, hips * 4, layer.q, spine * 4);
  multiply(out.q, spine * 4, out.q, hips * 4, swung, 0, -1);
}

/** offset = previous ⊗ conj(target), so that offset ⊗ target gives the previous pose back. */
export function captureOffset(offset: Pose, previous: Pose, target: Pose): void {
  const o = offset.q;
  const p = previous.q;
  const t = target.q;
  for (let i = 0; i < o.length; i += 4) {
    const ax = p[i]!;
    const ay = p[i + 1]!;
    const az = p[i + 2]!;
    const aw = p[i + 3]!;
    const bx = -t[i]!;
    const by = -t[i + 1]!;
    const bz = -t[i + 2]!;
    const bw = t[i + 3]!;
    let x = aw * bx + ax * bw + ay * bz - az * by;
    let y = aw * by - ax * bz + ay * bw + az * bx;
    let z = aw * bz + ax * by - ay * bx + az * bw;
    let w = aw * bw - ax * bx - ay * by - az * bz;
    if (w < 0) {
      x = -x;
      y = -y;
      z = -z;
      w = -w;
    }
    o[i] = x;
    o[i + 1] = y;
    o[i + 2] = z;
    o[i + 3] = w;
  }
  for (let k = 0; k < 3; k++) offset.hips[k] = previous.hips[k]! - target.hips[k]!;
}

/** pose ← slerp(identity, offset, k) ⊗ pose. */
export function applyOffset(pose: Pose, offset: Pose, k: number): void {
  if (k <= 0) return;
  const q = pose.q;
  const o = offset.q;
  for (let i = 0; i < q.length; i += 4) {
    const ax = o[i]! * k;
    const ay = o[i + 1]! * k;
    const az = o[i + 2]! * k;
    const aw = 1 + (o[i + 3]! - 1) * k;
    const bx = q[i]!;
    const by = q[i + 1]!;
    const bz = q[i + 2]!;
    const bw = q[i + 3]!;
    const x = aw * bx + ax * bw + ay * bz - az * by;
    const y = aw * by - ax * bz + ay * bw + az * bx;
    const z = aw * bz + ax * by - ay * bx + az * bw;
    const w = aw * bw - ax * bx - ay * by - az * bz;
    const n = 1 / (Math.hypot(x, y, z, w) || 1);
    q[i] = x * n;
    q[i + 1] = y * n;
    q[i + 2] = z * n;
    q[i + 3] = w * n;
  }
  for (let h = 0; h < 3; h++) pose.hips[h] = pose.hips[h]! + offset.hips[h]! * k;
}

/** Remaining share of an inertialised offset: 1 at the start, 0 after `durationMs`, flat at both ends. */
export function decayWeight(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  const t = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return 1 - t * t * (3 - 2 * t);
}
