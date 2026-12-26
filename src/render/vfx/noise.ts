/** Expanding rings for every noise the sim raises; the ring stops at the radius that was heard. */
import { Color } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import '../../sim/contracts/sound';
import { PLAYER_ID } from '../../sim/contracts/types';
import { decal, decalMaterial, DECAL_Y } from './ground';

const POOL = 10;
const LIFE_MS = 430;

/** Thin broken arcs: a sound passing, not a wall. */
const FRAGMENT = `
uniform float uAlpha;
uniform float uRadius;
uniform float uDash;
uniform vec3 uColor;
void main() {
  float r = length(vLocal) * uRadius;
  float line = 1.0 - smoothstep(0.012, 0.035, abs(r - uRadius + 0.05));
  float turn = atan(vLocal.x, vLocal.y) / 6.28318;
  // Loud: five long arcs. Quiet footsteps: many short ticks.
  float arcs = mix(step(0.45, fract(turn * 5.0)), step(0.7, fract(turn * uRadius * 8.0)), uDash);
  float alpha = line * arcs * uAlpha;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`;

export class NoiseRings {
  readonly meshes = Array.from({ length: POOL }, () => {
    const uniforms = {
      uAlpha: { value: 0 },
      uRadius: { value: 1 },
      uDash: { value: 0 },
      uColor: { value: new Color(0xb7c8c4) },
    };
    return { mesh: decal(decalMaterial(FRAGMENT, uniforms), 3), uniforms, age: LIFE_MS * 2, radius: 1, strength: 1, swallowed: false };
  });
  private next = 0;
  /** Forges, gutters or bells: here the thief reads their own voice. */
  listening = false;

  handle(event: SimEvent, height: number): void {
    if (event.type === 'noise') {
      const quiet = event.kind === 'footstep';
      const own = this.listening && event.sourceId === PLAYER_ID;
      this.spawn(event.pos.x, event.pos.z, height, event.radius, own ? (quiet ? 0.7 : 0.9) : quiet ? 0.3 : 0.6, quiet);
    } else if (event.type === 'sound:masked') {
      this.swallow(event.pos.x, event.pos.z);
    } else if (event.type === 'alarm:shout') {
      this.spawn(event.pos.x, event.pos.z, height, event.radius, 0.75, false);
    }
  }

  update(dtMs: number): void {
    for (const ring of this.meshes) {
      ring.age += dtMs;
      const t = ring.age / (this.listening ? LIFE_MS * 1.5 : LIFE_MS);
      ring.mesh.visible = t < 1;
      if (t >= 1) continue;
      // Covered by a hammer: it starts out and is drawn straight back.
      const reach = ring.swallowed ? Math.sin(Math.min(1, t * 2) * Math.PI) * 0.22 : 1 - (1 - t) * (1 - t);
      const radius = Math.max(0.15, ring.radius * reach);
      ring.mesh.scale.setScalar(radius * 2);
      ring.uniforms.uRadius.value = radius;
      ring.uniforms.uAlpha.value = ring.strength * (1 - t) * (1 - t * 0.4);
    }
  }

  clear(): void {
    for (const ring of this.meshes) ring.age = LIFE_MS * 2;
  }

  private swallow(x: number, z: number): void {
    for (const ring of this.meshes) {
      if (ring.age < LIFE_MS && Math.hypot(ring.mesh.position.x - x, ring.mesh.position.z - z) < 0.2) ring.swallowed = true;
    }
  }

  private spawn(x: number, z: number, height: number, radius: number, strength: number, dashed: boolean): void {
    const ring = this.meshes[this.next]!;
    this.next = (this.next + 1) % POOL;
    Object.assign(ring, { age: 0, radius, strength, swallowed: false });
    ring.uniforms.uDash.value = dashed ? 1 : 0;
    ring.mesh.position.set(x, height + DECAL_Y, z);
  }
}
