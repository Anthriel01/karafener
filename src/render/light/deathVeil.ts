/**
 * The death moment (DESIGN §11): lights go out one by one, farthest first, and the light on whoever
 * struck the hero down stays. A screen pass, so it takes flames and windows with it.
 */
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4, type OrthographicCamera } from 'three';
import type { Vec2 } from '../../sim/contracts/types';
import type { WorldView } from '../../sim/contracts/view';

const HOLES = 17;
const KILLER_M = 1.8;
/** How much of a lamp's reach still glows while the rest has sunk. */
const LAMP_SHARE = 0.75;

const VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = `
uniform vec4 uHoles[${HOLES}];   // centre in NDC, x radius in NDC, strength
uniform float uSquash;           // y radius over x radius, both in NDC
uniform float uDark;
varying vec2 vAt;
void main() {
  float open = 0.0;
  for (int i = 0; i < ${HOLES}; i++) {
    vec4 hole = uHoles[i];
    if (hole.w <= 0.0) continue;
    float d = length((vAt - hole.xy) / vec2(hole.z, hole.z * uSquash));
    open = max(open, hole.w * (1.0 - smoothstep(0.55, 1.15, d)));
  }
  gl_FragColor = vec4(0.004, 0.010, 0.013, uDark * (1.0 - open));
  #include <colorspace_fragment>
}
`;

export class DeathVeil {
  private readonly holes = Array.from({ length: HOLES }, () => new Vector4());
  private readonly uniforms = { uHoles: { value: this.holes }, uSquash: { value: 1 }, uDark: { value: 0 } };
  readonly mesh: Mesh;
  private readonly order: { x: number; z: number; r: number; d: number }[] = [];
  private readonly at = new Vector3();

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
  }

  /** `progress` 0..1; 0 hides the veil. */
  update(view: WorldView, camera: OrthographicCamera, pitch: number, progress: number, killer: Readonly<Vec2> | null): void {
    this.mesh.visible = progress > 0.001;
    if (!this.mesh.visible) return;
    const halfW = camera.right;
    const halfH = camera.top;
    this.uniforms.uSquash.value = (Math.sin(pitch) * halfW) / halfH;
    this.uniforms.uDark.value = 0.95 * Math.min(1, progress / 0.55);
    const from = killer ?? view.player.pos;
    const floor = view.player.height;

    let count = 0;
    for (const lamp of view.lamps) {
      if (!lamp.lit || count >= HOLES - 1) continue;
      const entry = (this.order[count] ??= { x: 0, z: 0, r: 0, d: 0 });
      entry.x = lamp.pos.x;
      entry.z = lamp.pos.z;
      entry.r = lamp.radius * LAMP_SHARE;
      entry.d = Math.hypot(lamp.pos.x - from.x, lamp.pos.z - from.z);
      count++;
    }
    this.order.length = count;
    this.order.sort((a, b) => b.d - a.d);

    for (let i = 0; i < HOLES - 1; i++) {
      const lamp = i < count ? this.order[i]! : null;
      if (!lamp) {
        this.holes[i]!.w = 0;
        continue;
      }
      // Each goes out in its own short beat, the nearest last.
      const t = Math.min(1, Math.max(0, (progress - (i / count) * 0.75) / 0.2));
      this.place(this.holes[i]!, camera, lamp.x, floor, lamp.z, lamp.r / halfW, 1 - t);
    }
    this.place(this.holes[HOLES - 1]!, camera, from.x, floor + 0.7, from.z, KILLER_M / halfW, 1);
  }

  private place(hole: Vector4, camera: OrthographicCamera, x: number, y: number, z: number, radius: number, strength: number): void {
    this.at.set(x, y, z).project(camera);
    hole.set(this.at.x, this.at.y, radius, strength);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
