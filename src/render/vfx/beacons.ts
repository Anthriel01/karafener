/**
 * Small things that mark a place: the thrown lantern lying where it fell, the cold ring around a
 * body whose light can be taken, and the flame growing on a lamp while someone relights it.
 */
import { AdditiveBlending, Color, Group, Sprite, SpriteMaterial, type Object3D, type ShaderMaterial } from 'three';
import { lerp } from '../../core/math';
import type { ContentIndex } from '../../sim/contracts/content';
import type { WorldView } from '../../sim/contracts/view';
import { decal, decalMaterial, DECAL_Y } from './ground';
import { glowTexture } from './textures';

const LANTERNS = 4;
const RINGS = 2;
const KINDLING = 4;
/** Sconce and post flames sit about this high. */
const LAMP_M = 1.9;

const RING = `
uniform float uAlpha;
uniform float uTime;
uniform vec3 uColor;
void main() {
  float r = length(vLocal);
  float line = 1.0 - smoothstep(0.02, 0.07, abs(r - 0.9));
  float inward = step(0.6, fract(r * 3.0 + uTime * 1.6)) * smoothstep(0.35, 0.9, r) * step(r, 0.9);
  float alpha = (line + inward * 0.25) * uAlpha;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`;

const glow = (color: number): Sprite => {
  const sprite = new Sprite(
    new SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: AdditiveBlending, depthWrite: false }),
  );
  sprite.visible = false;
  return sprite;
};

export class Beacons {
  readonly root = new Group();
  private readonly lanterns: { group: Group; halo: Sprite }[] = [];
  private readonly rings = Array.from({ length: RINGS }, () => {
    const uniforms = { uAlpha: { value: 0 }, uTime: { value: 0 }, uColor: { value: new Color(0x9fdcef) } };
    return { mesh: decal(decalMaterial(RING, uniforms, true), 4), uniforms };
  });
  private readonly kindling = Array.from({ length: KINDLING }, () => glow(0xffb04a));
  private time = 0;

  constructor(
    private readonly content: ContentIndex,
    lanternProp: Object3D,
  ) {
    for (let i = 0; i < LANTERNS; i++) {
      const group = new Group();
      const prop = lanternProp.clone(true);
      prop.rotation.set(0, i * 1.9, 1.25);
      const halo = glow(0xff9a38);
      halo.visible = true;
      halo.position.y = 0.2;
      group.add(prop, halo);
      group.visible = false;
      this.lanterns.push({ group, halo });
      this.root.add(group);
    }
    this.root.add(...this.rings.map((r) => r.mesh), ...this.kindling);
  }

  /** A walking light is in its bearer's hand (`carried`), not lying on the floor. */
  private carried(view: WorldView, pos: Readonly<{ x: number; z: number }>): boolean {
    for (const a of view.actors) {
      if (a.alive && this.content.actorDef(a.defId).handlamp && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < 0.15) return true;
    }
    return false;
  }

  update(view: WorldView, alpha: number, dtMs: number): void {
    this.time += dtMs / 1000;
    const floor = view.player.height;

    let lantern = 0;
    for (const pool of view.lightPools) {
      if (pool.source !== 'handlamp' || this.carried(view, pool.pos)) continue;
      const slot = this.lanterns[lantern];
      if (!slot) break;
      lantern++;
      slot.group.visible = true;
      slot.group.position.set(pool.pos.x, floor + 0.14, pool.pos.z);
      slot.halo.scale.setScalar(1 + Math.sin(this.time * 14 + lantern) * 0.08);
      slot.halo.material.opacity = 0.55 * Math.min(1, pool.ttlMs / 600);
    }
    for (let i = lantern; i < LANTERNS; i++) this.lanterns[i]!.group.visible = false;

    let ring = 0;
    for (const actor of view.actors) {
      const slot = this.rings[ring];
      if (!slot || !actor.alive || !actor.absorbable) continue;
      ring++;
      slot.mesh.visible = true;
      const x = lerp(actor.prevPos.x, actor.pos.x, alpha);
      slot.mesh.position.set(x, actor.height + DECAL_Y + 0.008, lerp(actor.prevPos.z, actor.pos.z, alpha));
      slot.mesh.scale.setScalar((actor.radius + 0.9) * 2);
      slot.uniforms.uTime.value = this.time;
      slot.uniforms.uAlpha.value = 0.7 + 0.3 * Math.sin(this.time * 9);
    }
    for (let i = ring; i < RINGS; i++) this.rings[i]!.mesh.visible = false;

    let kindled = 0;
    for (const lamp of view.lamps) {
      if (lamp.lit || lamp.relightProgress <= 0) continue;
      const sprite = this.kindling[kindled];
      if (!sprite) break;
      kindled++;
      const k = lamp.relightProgress;
      sprite.visible = true;
      sprite.position.set(lamp.pos.x, floor + LAMP_M, lamp.pos.z);
      // Catches in fits before it holds.
      const sputter = Math.sin(this.time * 31) * Math.sin(this.time * 17) > 0.55 - k ? 1 : 0.35;
      sprite.scale.setScalar(0.25 + 0.75 * k);
      sprite.material.opacity = (0.25 + 0.65 * k) * sputter;
    }
    for (let i = kindled; i < KINDLING; i++) this.kindling[i]!.visible = false;
  }

  dispose(): void {
    for (const { halo } of this.lanterns) halo.material.dispose();
    for (const ring of this.rings) (ring.mesh.material as ShaderMaterial).dispose();
    for (const sprite of this.kindling) sprite.material.dispose();
  }
}
