/**
 * The ring at the hero's feet says which light band they stand in, and nothing else: a narrow cold
 * petrol line in the dark, broken dull copper in twilight, full saffron when lit. Shape and width
 * change with the colour, so it reads without it. It only trembles when a watchman nearly had them.
 */
import { Color } from 'three';
import type { WorldView } from '../../sim/contracts/view';
import { decal, decalMaterial, DECAL_Y } from './ground';

const FRAGMENT = `
uniform float uBand;
uniform vec3 uColor;
void main() {
  float r = length(vLocal);
  float twilight = 1.0 - clamp(abs(uBand - 1.0), 0.0, 1.0);
  float lit = clamp(uBand - 1.0, 0.0, 1.0);
  float inner = mix(mix(0.82, 0.74, twilight), 0.66, lit);
  float ring = smoothstep(inner - 0.02, inner + 0.02, r) * (1.0 - smoothstep(0.9, 0.94, r));
  float turn = atan(vLocal.x, vLocal.y) / 6.28318;
  float dash = mix(1.0, step(0.38, fract(turn * 9.0)), twilight);
  float alpha = ring * dash * mix(mix(0.85, 0.9, twilight), 1.0, lit);
  // A thin ink bed keeps the line apart from the stone under it.
  float bed = smoothstep(inner - 0.09, inner - 0.02, r) * (1.0 - smoothstep(0.93, 1.0, r)) * 0.45 * dash;
  if (max(alpha, bed) < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.015, 0.025, 0.03), uColor, step(bed, alpha)), max(alpha, bed));
  #include <colorspace_fragment>
}
`;

const BAND_COLORS = [new Color(0x4f8596), new Color(0xa9683a), new Color(0xffb545)];

const SETTLE_MS = 140;
const TREMBLE_MS = 700;

export class FootRing {
  private readonly uniforms = {
    uBand: { value: 0 },
    uColor: { value: new Color() },
  };
  readonly mesh = decal(decalMaterial(FRAGMENT, this.uniforms), 4);
  private shown = 0;
  private settleIn = -1;
  private trembleMs = 0;

  /** A small bump of the ring once `delayMs` have passed: the new band has arrived. */
  settle(delayMs: number): void {
    this.settleIn = delayMs + SETTLE_MS;
  }

  /** Near escape: the ring shivers and calms down. */
  tremble(): void {
    this.trembleMs = TREMBLE_MS;
  }

  update(view: WorldView, x: number, z: number, dtMs: number): void {
    const player = view.player;
    this.mesh.visible = player.alive;
    this.settleIn = Math.max(-1, this.settleIn - dtMs);
    this.trembleMs = Math.max(0, this.trembleMs - dtMs);
    const bump = this.settleIn >= 0 && this.settleIn < SETTLE_MS ? Math.sin((Math.PI * this.settleIn) / SETTLE_MS) : 0;
    const shiver = (this.trembleMs / TREMBLE_MS) * 0.07;
    this.mesh.position.set(
      x + Math.sin(this.trembleMs * 0.11) * shiver,
      player.height + DECAL_Y,
      z + Math.cos(this.trembleMs * 0.14) * shiver,
    );
    this.mesh.scale.setScalar(1.25 + bump * 0.22);
    this.shown += (player.band - this.shown) * Math.min(1, dtMs / 60);
    this.uniforms.uBand.value = this.shown;
    this.uniforms.uColor.value.copy(BAND_COLORS[player.band]!);
  }
}
