/**
 * Everything that burns or stains: light pools on the floor (fire, soot, arrow ember), the boss that
 * set itself alight and its sweeping beam.
 */
import { AdditiveBlending, Color, Group, Sprite, SpriteMaterial, type Vector3, type ShaderMaterial } from 'three';
import { segmentRectEntry } from '../../core/geometry';
import { lerp, type Vec2 } from '../../core/math';
import type { ContentIndex } from '../../sim/contracts/content';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import { decal, decalMaterial, DECAL_Y } from './ground';
import { Ribbon } from './ribbon';
import { glowTexture } from './textures';

const FLAMES = 56;
const PATCHES = 8;
const BEAM_MIN_LENGTH = 7;

const PATCH = `
uniform float uAlpha;
uniform float uTime;
uniform float uRim;
uniform vec3 uColor;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y);
}
void main() {
  float ragged = length(vLocal) + (n(vAt.xz * 4.0 + uTime * 0.6) - 0.5) * 0.32;
  float alpha = (1.0 - smoothstep(0.72, 0.98, ragged)) * uAlpha * (0.75 + 0.25 * n(vAt.xz * 7.0 - uTime));
  // A broken saffron edge marks how far a fallen ember reaches.
  float turn = atan(vLocal.x, vLocal.y) / 6.28318;
  float rim = (1.0 - smoothstep(0.012, 0.04, abs(length(vLocal) - 0.94))) * step(0.3, fract(turn * 12.0 + uTime * 0.15)) * uRim;
  if (max(alpha, rim) < 0.01) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.68, 0.22), step(alpha, rim)), max(alpha, rim));
  #include <colorspace_fragment>
}
`;

export class Fire {
  readonly root = new Group();
  private readonly flames: Sprite[] = [];
  private readonly patches = Array.from({ length: PATCHES }, () => {
    const uniforms = { uAlpha: { value: 0 }, uTime: { value: 0 }, uRim: { value: 0 }, uColor: { value: new Color() } };
    return { mesh: decal(decalMaterial(PATCH, uniforms), 1), uniforms };
  });
  private readonly beam = new Ribbon(18, 0xffb656);
  private readonly from: Vec2 = { x: 0, z: 0 };
  private readonly to: Vec2 = { x: 0, z: 0 };
  private used = 0;
  private time = 0;

  constructor(private readonly content: ContentIndex) {
    for (let i = 0; i < FLAMES; i++) {
      const flame = new Sprite(
        new SpriteMaterial({ map: glowTexture(), transparent: true, blending: AdditiveBlending, depthWrite: false }),
      );
      flame.visible = false;
      this.flames.push(flame);
    }
    this.root.add(...this.flames, ...this.patches.map((p) => p.mesh), this.beam.mesh);
  }

  update(view: WorldView, alpha: number, forward: Vector3, dtMs: number): void {
    this.time += dtMs / 1000;
    this.used = 0;
    let patch = 0;
    for (const pool of view.lightPools) {
      if (pool.source === 'handlamp') continue;
      const slot = this.patches[patch];
      if (!slot) break;
      patch++;
      const soot = pool.source === 'soot';
      const fadeOut = Math.min(1, pool.ttlMs / 500);
      slot.mesh.visible = true;
      slot.mesh.position.set(pool.pos.x, DECAL_Y - 0.01 + patch * 0.001, pool.pos.z);
      const ember = pool.source === 'arrow';
      slot.mesh.scale.setScalar(pool.radius * (soot ? 2.2 : ember ? 2 : 1.5));
      slot.uniforms.uTime.value = this.time;
      slot.uniforms.uAlpha.value = fadeOut * (soot ? 0.72 : ember ? 0.3 : 0.4);
      slot.uniforms.uRim.value = ember ? fadeOut * 0.85 : 0;
      slot.uniforms.uColor.value.setHex(soot ? 0x03070a : ember ? 0xe08a2a : 0x8a3510);
      if (ember) this.flicker(pool.pos.x, 0.08, pool.pos.z, 0.16, 9, 0.5 * fadeOut);
      if (pool.source === 'effect') this.flicker(pool.pos.x, 0.05, pool.pos.z, pool.radius * 0.72, 11, 0.55 * fadeOut);
    }
    // Cauterising: the flame at the wound is what gives the hero away.
    const { player } = view;
    if (player.action?.id === 'mend') {
      const x = lerp(player.prevPos.x, player.pos.x, alpha) + Math.sin(player.facing) * 0.22;
      const z = lerp(player.prevPos.z, player.pos.z, alpha) + Math.cos(player.facing) * 0.22;
      this.flicker(x, player.height + 0.9, z, 0.2, 16, 0.46);
      const slot = this.patches[patch];
      if (slot) {
        patch++;
        slot.mesh.visible = true;
        slot.mesh.position.set(x, player.height + DECAL_Y - 0.008, z);
        slot.mesh.scale.setScalar(2.1);
        slot.uniforms.uTime.value = this.time * 3;
        slot.uniforms.uAlpha.value = 0.5 + 0.18 * Math.sin(this.time * 19) * Math.sin(this.time * 7);
        slot.uniforms.uRim.value = 0;
        slot.uniforms.uColor.value.setHex(0xe07024);
      }
    }
    for (let i = patch; i < PATCHES; i++) this.patches[i]!.mesh.visible = false;

    this.beam.mesh.visible = false;
    for (const actor of view.actors) {
      if (!actor.alive) continue;
      const x = lerp(actor.prevPos.x, actor.pos.x, alpha);
      const z = lerp(actor.prevPos.z, actor.pos.z, alpha);
      if (actor.burning) this.flicker(x, actor.height + 0.45, z, actor.radius, 16, 0.8);
      this.sweepBeam(view, actor, x, z, forward);
    }
    for (let i = this.used; i < FLAMES; i++) this.flames[i]!.visible = false;
  }

  /** The fire left on a dying boss, `strength` 1 → 0 as the lantern drains it. */
  dying(at: Vector3, radius: number, strength: number): void {
    if (strength > 0.05) this.flicker(at.x, at.y, at.z, radius, Math.ceil(16 * strength), 0.8 * strength);
  }

  /** Flame tongues rising and dying on a phase of their own; no two move alike. */
  private flicker(x: number, y: number, z: number, radius: number, count: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const flame = this.flames[this.used];
      if (!flame) return;
      this.used++;
      const life = (this.time * (1.1 + ((i * 7) % 5) * 0.17) + i * 0.381) % 1;
      const angle = i * 2.39996;
      const spread = radius * Math.sqrt((i + 0.5) / count);
      flame.visible = true;
      flame.position.set(
        x + Math.cos(angle) * spread + Math.sin(this.time * 5 + i) * 0.04,
        y + life * size * 1.3,
        z + Math.sin(angle) * spread,
      );
      const s = size * (1 - life * 0.7);
      flame.scale.set(s * 0.75, s * 1.35, 1);
      flame.material.color.setHex(0xffc261).lerp(EMBER_RED, life);
      flame.material.opacity = Math.sin(Math.PI * Math.min(1, life * 1.15)) * 0.85;
    }
  }

  private sweepBeam(view: WorldView, actor: ActorView, x: number, z: number, forward: Vector3): void {
    const action = actor.action;
    if (!action || !this.content.attacks.has(action.id)) return;
    const shape = this.content.attacks.get(action.id).shape;
    if (shape.kind !== 'line' || shape.length < BEAM_MIN_LENGTH) return;
    const { windup, active } = action.durations;
    if (action.elapsedMs < windup * 0.75 || action.elapsedMs > windup + active) return;
    const firing = action.elapsedMs >= windup;
    const sin = Math.sin(actor.facing);
    const cos = Math.cos(actor.facing);
    this.from.x = x;
    this.from.z = z;
    this.to.x = x + sin * shape.length;
    this.to.z = z + cos * shape.length;
    let hit = 1;
    for (const blocker of view.level.blockers) {
      if (blocker.height !== 'high') continue;
      const entry = segmentRectEntry(this.from, this.to, blocker.rect);
      if (entry !== null && entry < hit) hit = entry;
    }
    const length = shape.length * hit;
    const points = this.beam.points;
    points.forEach((p, i) => {
      const t = 0.06 + (i / (points.length - 1)) * 0.94;
      p.set(x + sin * length * t, actor.height + 1.15 - t * 0.55, z + cos * length * t);
    });
    this.beam.mesh.visible = true;
    this.beam.uniforms.uHead.value = 1;
    this.beam.uniforms.uTail.value = 2;
    this.beam.uniforms.uAlpha.value = firing ? 0.9 : 0.22;
    this.beam.commit(firing ? shape.width + Math.sin(this.time * 37) * 0.07 : 0.12, forward, 0.1);
    this.flicker(x + sin * length, actor.height + 0.1, z + cos * length, 0.3, firing ? 8 : 0, 0.55);
  }

  dispose(): void {
    for (const flame of this.flames) flame.material.dispose();
    for (const patch of this.patches) (patch.mesh.material as ShaderMaterial).dispose();
    this.beam.dispose();
  }
}

const EMBER_RED = new Color(0x8c2a10);
