/**
 * The price of long darkness (v2): the thief's breath starts to fog, the colour of the night closes in
 * from the edges of the frame, and frost lies under the thing that walks in it.
 */
import { Group, Mesh, PlaneGeometry, ShaderMaterial, type Vector3 } from 'three';
import { lerp } from '../../core/math';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import type { Puffs } from './puffs';
import { Ring, type Ripples, type RingLook } from './rings';
import { noiseTexture } from './textures';

const FROST = 0xbfe0ea;

const VIGNETTE_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const VIGNETTE_FRAGMENT = `
uniform float uAmount;
uniform float uTime;
varying vec2 vAt;
uniform sampler2D uNoise;
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture2D(uNoise, (i + f + 0.5) / 256.0).r;
}
void main() {
  float r = length(vAt * vec2(1.0, 0.92));
  // The rime moves the edge by at most 0.13: inside that the night is clear.
  if (r + 0.13 * uAmount < 1.06 - uAmount * 0.72) discard;
  // Ragged and uneven, like rime creeping in: never a row of equal teeth.
  vec2 p = vAt * vec2(1.78, 1.0);
  float rime = 0.14 * (noise(p * 4.0 + vec2(0.0, uTime * 0.04)) - 0.5) + 0.09 * (noise(p * 11.0) - 0.5) + 0.03 * (noise(mat2(0.8, -0.6, 0.6, 0.8) * p * 27.0) - 0.5);
  float edge = smoothstep(1.06 - uAmount * 0.72, 1.42 - uAmount * 0.38, r + rime * uAmount);
  // A pale lip of rime at the front of the dark, so it reads even on a night already black.
  float lip = smoothstep(0.0, 0.22, edge) * (1.0 - smoothstep(0.22, 0.62, edge));
  // Fine grain, turned off the pixel grid so it reads as crystals and not as static.
  if (lip > 0.0) lip *= 0.82 + 0.36 * noise(mat2(0.8, 0.6, -0.6, 0.8) * p * 34.0);
  float alpha = max(edge * 0.93, lip * 0.46) * uAmount;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(mix(vec3(0.006, 0.026, 0.05), vec3(0.42, 0.62, 0.72), min(lip, 1.0)), alpha);
  #include <colorspace_fragment>
}
`;

export class Cold {
  readonly root = new Group();
  private readonly uniforms = { uAmount: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noiseTexture() } };
  private readonly vignette: Mesh;
  private readonly frost = [new Ring(FROST, 3), new Ring(FROST, 3)];
  private readonly look: RingLook = {};
  private amount = 0;
  private breathMs = 0;
  private time = 0;

  constructor(
    private readonly ripples: Ripples,
    private readonly puffs: Puffs,
  ) {
    this.vignette = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VIGNETTE_VERTEX,
        fragmentShader: VIGNETTE_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.vignette.frustumCulled = false;
    this.vignette.renderOrder = 30;
    this.vignette.visible = false;
    this.root.add(this.vignette, ...this.frost.map((r) => r.mesh));
  }

  handle(event: SimEvent, view: WorldView): void {
    if (event.type === 'zemheri:entered' || event.type === 'zemheri:banished') {
      const y = heightAt(view.level, event.pos);
      const out = event.type === 'zemheri:banished';
      this.ripples.spawn(event.pos.x, y, event.pos.z, out ? 0.6 : 2.6, out ? 3.4 : 0.6, 700, 0.8, FROST, 0.12, 14);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.puffs.emit(event.pos.x + Math.sin(a) * 0.4, y + 0.4, event.pos.z + Math.cos(a) * 0.4, FROST, 0.8, 900, Math.sin(a) * 0.8, 0.5, Math.cos(a) * 0.8, 0.5);
      }
    }
  }

  update(view: WorldView, feet: Vector3, alpha: number, dtMs: number): void {
    this.time += dtMs / 1000;
    const state = view.zemheri;
    const stage = state?.stage ?? 'none';
    const target = stage === 'hunting' ? 1 : stage === 'chill' ? 0.74 : 0;
    // It creeps in and lets go at once.
    const rate = target > this.amount ? 1400 : 320;
    this.amount += (target - this.amount) * (1 - Math.exp(-dtMs / rate));
    if (this.amount < 0.01) this.amount = 0;
    this.uniforms.uAmount.value = this.amount;
    this.uniforms.uTime.value = this.time;
    this.vignette.visible = this.amount > 0;

    if (stage !== 'none' && view.player.alive) {
      this.breathMs -= dtMs;
      if (this.breathMs <= 0) {
        this.breathMs = stage === 'hunting' ? 1000 : 1600;
        const fx = Math.sin(view.player.facing);
        const fz = Math.cos(view.player.facing);
        for (let i = 0; i < 3; i++) {
          this.puffs.emit(feet.x + fx * (0.38 + i * 0.1), feet.y + 1.38, feet.z + fz * (0.38 + i * 0.1), 0xe2f2f6, 0.46 + i * 0.16, 850 + i * 240, fx * (0.55 - i * 0.12), 0.16 + i * 0.05, fz * (0.55 - i * 0.12), 0.85);
        }
      }
    } else this.breathMs = 0;

    const beast = state?.beast;
    if (!beast) {
      this.frost.forEach((r) => r.hide());
      return;
    }
    const x = lerp(beast.prevPos.x, beast.pos.x, alpha);
    const z = lerp(beast.prevPos.z, beast.pos.z, alpha);
    const floor = heightAt(view.level, beast.pos);
    this.look.width = 0.07;
    this.look.dashes = 18;
    this.look.gap = 0.5;
    this.look.turn = this.time * 0.02;
    this.look.fill = 0.35;
    this.frost[0]!.show(x, floor, z, 1.1, 0.5, this.look);
    // Once it has heard him, a second ring keeps beating outward.
    if (!beast.hunting) this.frost[1]!.hide();
    else {
      const beat = (this.time * 1.6) % 1;
      this.look.fill = 0;
      this.look.width = 0.1;
      this.frost[1]!.show(x, floor, z, 1.1 + beat * 1.3, 0.6 * (1 - beat), this.look);
    }
  }

  clear(): void {
    this.amount = 0;
    this.breathMs = 0;
    this.vignette.visible = false;
    this.frost.forEach((r) => r.hide());
  }

  dispose(): void {
    this.vignette.geometry.dispose();
    (this.vignette.material as ShaderMaterial).dispose();
    this.frost.forEach((r) => r.dispose());
  }
}
