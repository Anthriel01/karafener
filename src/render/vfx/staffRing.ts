/**
 * The watchman's staff striking stone (DESIGN §12): one short, whole ring where the iron met the
 * floor. It shows through walls, as the sound carries through them. No ring means he has stopped.
 */
import { Color, type ShaderMaterial } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import { decal, decalMaterial, DECAL_Y } from './ground';

const POOL = 6;
const LIFE_MS = 300;
const FROM_M = 0.3;
const TO_M = 1.35;

const FRAGMENT = `
uniform float uAlpha;
uniform float uRadius;
uniform vec3 uColor;
void main() {
  float r = length(vLocal) * uRadius;
  float line = 1.0 - smoothstep(0.022, 0.05, abs(r - uRadius + 0.06));
  float alpha = line * uAlpha;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`;

export class StaffRings {
  readonly meshes = Array.from({ length: POOL }, () => {
    const uniforms = { uAlpha: { value: 0 }, uRadius: { value: 1 }, uColor: { value: new Color(0xd9cdb4) } };
    const material = decalMaterial(FRAGMENT, uniforms);
    material.depthTest = false;
    return { mesh: decal(material, 3), uniforms, age: LIFE_MS };
  });
  private next = 0;

  handle(event: SimEvent, view: { actors: readonly { id: number; height: number }[] }): void {
    if (event.type !== 'staff:strike') return;
    const ring = this.meshes[this.next]!;
    this.next = (this.next + 1) % POOL;
    ring.age = 0;
    const height = view.actors.find((a) => a.id === event.actorId)?.height ?? 0;
    ring.mesh.position.set(event.pos.x, height + DECAL_Y, event.pos.z);
  }

  update(dtMs: number): void {
    for (const ring of this.meshes) {
      ring.age += dtMs;
      const t = ring.age / LIFE_MS;
      ring.mesh.visible = t < 1;
      if (t >= 1) continue;
      const radius = FROM_M + (TO_M - FROM_M) * (1 - (1 - t) * (1 - t));
      ring.mesh.scale.setScalar(radius * 2);
      ring.uniforms.uRadius.value = radius;
      ring.uniforms.uAlpha.value = 0.75 * (1 - t * t);
    }
  }

  clear(): void {
    for (const ring of this.meshes) ring.age = LIFE_MS;
  }

  dispose(): void {
    for (const ring of this.meshes) (ring.mesh.material as ShaderMaterial).dispose();
  }
}
