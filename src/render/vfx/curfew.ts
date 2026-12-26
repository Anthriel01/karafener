/**
 * The lantern law, without a word: at each stroke of the night bell every flame ducks, the last one
 * longest. While the watch takes the thief for a lamplighter, a broken circle marks the distance at
 * which they stop believing it; it falls apart the moment they do.
 */
import { Group, Mesh, type MeshStandardMaterial, type ShaderMaterial } from 'three';
import type { Vector3 } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import { decal, decalMaterial, DECAL_Y } from './ground';
import { Ring } from './rings';
import type { Scenery } from './scenery';

const LAMPS = 16;
const WARN_MS = 1500;
const FINAL_MS = 2800;
const LAW_FADE_MS = 320;

const DUSK = `
uniform float uAlpha;
void main() {
  float r = length(vLocal);
  float alpha = (1.0 - smoothstep(0.35, 1.0, r)) * uAlpha;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(0.008, 0.02, 0.026, alpha);
  #include <colorspace_fragment>
}
`;

export class Curfew {
  readonly root = new Group();
  private readonly dusk = Array.from({ length: LAMPS }, () => {
    const uniforms = { uAlpha: { value: 0 } };
    return { mesh: decal(decalMaterial(DUSK, uniforms), 2), uniforms };
  });
  private readonly law = new Ring(0xb9cfd2, 3);
  private age = 0;
  private life = 0;
  private depth = 0;
  private shown = 0;
  private time = 0;

  constructor() {
    this.root.add(...this.dusk.map((d) => d.mesh), this.law.mesh);
  }

  handle(event: SimEvent): void {
    if (event.type !== 'curfew:bell') return;
    this.age = 0;
    this.life = event.final ? FINAL_MS : WARN_MS;
    this.depth = event.final ? 1 : 0.8;
  }

  clear(): void {
    this.life = 0;
    this.shown = 0;
    this.law.hide();
    for (const d of this.dusk) d.mesh.visible = false;
  }

  /** How far the flames are down right now, 0..1: a fast duck, a slow recovery. */
  private duck(dtMs: number): number {
    if (this.age >= this.life) return 0;
    this.age += dtMs;
    const t = Math.min(1, this.age / this.life);
    return this.depth * (t < 0.1 ? t / 0.1 : (1 - (t - 0.1) / 0.9) ** 2);
  }

  update(view: WorldView, scenery: Scenery, feet: Vector3, safeM: number, dtMs: number): void {
    this.time += dtMs / 1000;
    const k = this.duck(dtMs);
    let used = 0;
    if (k > 0.01) {
      for (const lamp of view.lamps) {
        if (!lamp.lit) continue;
        // The room sets the glass every frame before this runs; this only takes some of it away.
        const glass = scenery.get(`lampGlass/${lamp.id}`);
        if (glass instanceof Mesh) (glass.material as MeshStandardMaterial).emissiveIntensity *= 1 - 0.75 * k;
        const slot = this.dusk[used];
        if (!slot) continue;
        used++;
        slot.mesh.visible = true;
        slot.mesh.position.set(lamp.pos.x, heightAt(view.level, lamp.pos) + DECAL_Y, lamp.pos.z);
        slot.mesh.scale.setScalar(lamp.radius * 2.3);
        slot.uniforms.uAlpha.value = 0.72 * k;
      }
    }
    for (let i = used; i < LAMPS; i++) this.dusk[i]!.mesh.visible = false;

    const passing = view.curfew?.passing === true;
    this.shown = Math.min(1, Math.max(0, this.shown + (passing ? dtMs : -dtMs) / LAW_FADE_MS));
    if (this.shown <= 0) {
      this.law.hide();
      return;
    }
    // Losing it, the circle swells and its dashes wear away.
    const gone = passing ? 0 : 1 - this.shown;
    this.law.show(feet.x, feet.y, feet.z, safeM * (1 + gone * 0.12), 0.34 * this.shown, {
      width: 0.045,
      dashes: 44,
      gap: 0.5 + gone * 0.4,
      turn: this.time * 0.006,
    });
  }

  dispose(): void {
    for (const d of this.dusk) (d.mesh.material as ShaderMaterial).dispose();
    this.law.dispose();
  }
}
