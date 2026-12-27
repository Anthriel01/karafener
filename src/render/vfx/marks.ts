/**
 * The one mark above a watchman's head, told apart by shape alone: an open arc filling up while
 * suspicious, a solid wedge once alerted. Nothing over a calm head.
 */
import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { ActorView, WorldView } from '../../sim/contracts/view';

const POOL = 8;

const VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = `
uniform float uFill;
uniform float uAlerted;
uniform float uAlpha;
varying vec2 vAt;
const vec3 BONE = vec3(0.86, 0.90, 0.86);
const vec3 COPPER = vec3(1.0, 0.56, 0.18);
const vec3 INK = vec3(0.02, 0.035, 0.04);
void main() {
  float ink = 0.0;
  float body = 0.0;
  vec3 color = BONE;
  if (uAlerted > 0.5) {
    // Downward wedge: wide at the top, a point at the bottom.
    float inside = min(0.62 - vAt.y, (vAt.y + 0.72) * 0.5 - abs(vAt.x));
    body = step(0.0, inside);
    ink = step(-0.14, inside);
    color = COPPER;
  } else {
    // A horseshoe open at the bottom; it fills clockwise from the lower left.
    float r = length(vAt);
    float turn = (atan(vAt.x, vAt.y) + 2.36) / 4.72;
    float open = step(0.0, turn) * step(turn, 1.0);
    float full = step(turn, uFill);
    body = open * step(abs(r - 0.62), mix(0.05, 0.17, full));
    ink = step(abs(r - 0.62), 0.27) * step(-0.05, turn) * step(turn, 1.05);
    color = mix(BONE, COPPER, full);
  }
  float alpha = max(body, ink * 0.8) * uAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(mix(INK, color, body), alpha);
  #include <colorspace_fragment>
}
`;

export class AwarenessMarks {
  private readonly geometry = new PlaneGeometry(1, 1);
  readonly meshes = Array.from({ length: POOL }, () => {
    const material = new ShaderMaterial({
      uniforms: { uFill: { value: 0 }, uAlerted: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(this.geometry, material);
    mesh.renderOrder = 20;
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  });
  private readonly towards = new Vector3();

  update(view: WorldView, forward: Vector3): void {
    let used = 0;
    for (const actor of view.actors) {
      if (used >= POOL) break;
      if (!actor.alive || !this.marked(actor)) continue;
      const mesh = this.meshes[used++]!;
      const alerted = actor.awareness === 'alerted' || actor.awareness === 'startled';
      mesh.visible = true;
      mesh.position.set(actor.pos.x, actor.height + (actor.isBoss ? 2.75 : 1.95), actor.pos.z);
      mesh.lookAt(this.towards.copy(mesh.position).sub(forward));
      mesh.scale.setScalar(alerted ? 0.46 : 0.5);
      const uniforms = (mesh.material as ShaderMaterial).uniforms;
      uniforms.uAlerted!.value = alerted ? 1 : 0;
      uniforms.uFill!.value = Math.max(0.12, actor.suspicion);
      uniforms.uAlpha!.value = 1;
    }
    for (; used < POOL; used++) this.meshes[used]!.visible = false;
  }

  private marked(actor: ActorView): boolean {
    if (actor.awareness === 'unaware' || actor.awareness === 'uneasy') return actor.suspicion > 0.04;
    return true;
  }

  dispose(): void {
    this.geometry.dispose();
    for (const mesh of this.meshes) (mesh.material as ShaderMaterial).dispose();
  }
}
