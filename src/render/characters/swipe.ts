/**
 * The smear behind a swung weapon: a strip swept between two points of the blade over the last few
 * frames, so a strike reads even when the clip crosses its whole arc in three frames.
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { ActionView } from '../../sim/contracts/view';

const SAMPLES = 9;
/** Catmull-Rom subdivisions between two frame samples: a fast swing leaves no corners. */
const STEPS = 4;
const POINTS = (SAMPLES - 1) * STEPS + 1;
const LEAD_MS = 70;
const TAIL_MS = 70;
const SAMPLE_LIFE_MS = 130;

const VERTEX = `
attribute float age;
attribute float edge;
varying float vAge;
varying float vEdge;
void main() {
  vAge = age;
  vEdge = edge;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = `
uniform vec3 uColor;
uniform float uAlpha;
varying float vAge;
varying float vEdge;
void main() {
  float fade = 1.0 - vAge;
  float alpha = fade * fade * (0.15 + 0.85 * vEdge * vEdge) * uAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.96, 0.86), vEdge * fade * 0.5), alpha);
  #include <colorspace_fragment>
}
`;

/** Blade from guard to tip along the weapon's own +y. */
export interface Blade {
  from: number;
  to: number;
  color: number;
}

export const inStrike = ({ elapsedMs, durations: { windup, active } }: ActionView): boolean =>
  elapsedMs >= windup - LEAD_MS && elapsedMs < windup + active + TAIL_MS;

export class Swipe {
  readonly mesh: Mesh;
  private readonly positions = new Float32Array(POINTS * 2 * 3);
  private readonly ages = new Float32Array(POINTS * 2);
  private readonly base = Array.from({ length: SAMPLES }, () => new Vector3());
  private readonly tip = Array.from({ length: SAMPLES }, () => new Vector3());
  private readonly born = new Array<number>(SAMPLES).fill(-1e9);
  private count = 0;
  private clock = 0;

  constructor(private readonly blade: Blade) {
    const geometry = new BufferGeometry();
    const edge = new Float32Array(POINTS * 2);
    const index = new Uint16Array((POINTS - 1) * 6);
    for (let i = 0; i < POINTS; i++) {
      edge[i * 2 + 1] = 1;
      if (i < POINTS - 1) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    }
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setAttribute('age', new BufferAttribute(this.ages, 1));
    geometry.setAttribute('edge', new BufferAttribute(edge, 1));
    geometry.setIndex(new BufferAttribute(index, 1));
    const material = new ShaderMaterial({
      uniforms: { uColor: { value: new Color(blade.color) }, uAlpha: { value: 0.85 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: 2,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /**
   * `hand` is the weapon slot with up-to-date world matrices; `dtMs` is 0 during hitstop, which holds
   * the smear frozen with the pose.
   */
  update(hand: Object3D, striking: boolean, dtMs: number): void {
    if (dtMs <= 0) return;
    this.clock += dtMs;
    if (striking) {
      for (let i = SAMPLES - 1; i > 0; i--) {
        this.base[i]!.copy(this.base[i - 1]!);
        this.tip[i]!.copy(this.tip[i - 1]!);
        this.born[i] = this.born[i - 1]!;
      }
      hand.localToWorld(this.base[0]!.set(0, this.blade.from, 0));
      hand.localToWorld(this.tip[0]!.set(0, this.blade.to, 0));
      this.born[0] = this.clock;
      this.count = Math.min(SAMPLES, this.count + 1);
    }
    while (this.count > 0 && this.clock - this.born[this.count - 1]! > SAMPLE_LIFE_MS) this.count--;
    this.mesh.visible = this.count > 1;
    if (this.mesh.visible) this.build();
  }

  private build(): void {
    const last = this.count - 1;
    for (let i = 0; i < POINTS; i++) {
      const at = (i / (POINTS - 1)) * last;
      const k = Math.min(last - 1, Math.floor(at));
      const t = at - k;
      this.spline(this.base, k, t, last, i * 6);
      this.spline(this.tip, k, t, last, i * 6 + 3);
      const born = this.born[k]! + (this.born[k + 1]! - this.born[k]!) * t;
      this.ages[i * 2] = this.ages[i * 2 + 1] = Math.min(1, (this.clock - born) / SAMPLE_LIFE_MS);
    }
    this.mesh.geometry.attributes.position!.needsUpdate = true;
    this.mesh.geometry.attributes.age!.needsUpdate = true;
  }

  private spline(samples: readonly Vector3[], k: number, t: number, last: number, out: number): void {
    const p0 = samples[Math.max(0, k - 1)]!;
    const p1 = samples[k]!;
    const p2 = samples[k + 1]!;
    const p3 = samples[Math.min(last, k + 2)]!;
    const t2 = t * t;
    const t3 = t2 * t;
    const a = -0.5 * t3 + t2 - 0.5 * t;
    const b = 1.5 * t3 - 2.5 * t2 + 1;
    const c = -1.5 * t3 + 2 * t2 + 0.5 * t;
    const d = 0.5 * t3 - 0.5 * t2;
    this.positions[out] = a * p0.x + b * p1.x + c * p2.x + d * p3.x;
    this.positions[out + 1] = a * p0.y + b * p1.y + c * p2.y + d * p3.y;
    this.positions[out + 2] = a * p0.z + b * p1.z + c * p2.z + d * p3.z;
  }

  clear(): void {
    this.count = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
