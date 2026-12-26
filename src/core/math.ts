/** Ground-plane vector in metres. x points right, z points "down" on a top-down map; y is up and not stored here. */
export interface Vec2 {
  x: number;
  z: number;
}

/** Axis-aligned rectangle on the ground plane: (x, z) is the min corner, w along +x, d along +z (metres). */
export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export const vec = (x = 0, z = 0): Vec2 => ({ x, z });
export const clone = (a: Readonly<Vec2>): Vec2 => ({ x: a.x, z: a.z });
export const add = (a: Readonly<Vec2>, b: Readonly<Vec2>): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Readonly<Vec2>, b: Readonly<Vec2>): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Readonly<Vec2>, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const dot = (a: Readonly<Vec2>, b: Readonly<Vec2>): number => a.x * b.x + a.z * b.z;
export const length = (a: Readonly<Vec2>): number => Math.hypot(a.x, a.z);
export const lengthSq = (a: Readonly<Vec2>): number => a.x * a.x + a.z * a.z;
export const distance = (a: Readonly<Vec2>, b: Readonly<Vec2>): number => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
export const lerpVec = (a: Readonly<Vec2>, b: Readonly<Vec2>, t: number): Vec2 => ({
  x: lerp(a.x, b.x, t),
  z: lerp(a.z, b.z, t),
});

/** Unit vector, or (0, 0) for a zero-length input. */
export function normalize(a: Readonly<Vec2>): Vec2 {
  const len = Math.hypot(a.x, a.z);
  return len > 1e-9 ? { x: a.x / len, z: a.z / len } : { x: 0, z: 0 };
}

/** Shortens `a` to at most `max` length; shorter vectors are returned unchanged. */
export function limit(a: Readonly<Vec2>, max: number): Vec2 {
  const len = Math.hypot(a.x, a.z);
  return len > max && len > 0 ? { x: (a.x / len) * max, z: (a.z / len) * max } : clone(a);
}
