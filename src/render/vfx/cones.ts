/**
 * Vision cones on the ground, clipped by high blockers, drawn as lines and never as a filled area:
 * a cool bone outline with faint hatching while unaware; a copper front that grows from the eyes
 * towards the hero while suspicion rises (contact is detection); a heavy double outline when alerted.
 */
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector2 } from 'three';
import { angleDiff, DEG2RAD } from '../../core/angle';
import { segmentRectEntry } from '../../core/geometry';
import { lerp, type Rect, type Vec2 } from '../../core/math';
import type { ContentIndex, EnemyDef } from '../../sim/contracts/content';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import type { GridUniforms } from '../light/lightGrid';
import { DECAL_Y } from './ground';

const POOL = 6;
const RAYS = 48;
/** Guards farther than this from the hero show a cone only when they are suspicious. */
const NEAR_M = 11;

const VERTEX = `
attribute float rim;      // 0 at the eyes .. 1 on the far edge
varying float vRim;
varying vec3 vAt;
void main() {
  vRim = rim;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}
`;

const FRAGMENT = `
uniform sampler2D uKfGrid;
uniform vec4 uKfXform;
uniform vec2 uKfBands;
uniform vec2 uEye;
uniform float uFacing;
uniform float uHalf;
uniform float uFill;
uniform float uAlerted;
uniform float uHero;       // distance to the hero
uniform float uHeroAngle;  // direction to the hero, from facing
uniform float uAlpha;
varying float vRim;
varying vec3 vAt;
const vec3 BONE = vec3(0.60, 0.72, 0.72);
const vec3 COPPER = vec3(0.92, 0.47, 0.16);
float line(float distance, float width) {
  return 1.0 - smoothstep(width * 0.6, width, distance);
}
void main() {
  // Measured per pixel: an angle cannot be interpolated out of the apex vertex.
  vec2 d = vAt.xz - uEye;
  float r = length(d);
  float turned = atan(d.x, d.y) - uFacing;
  float a = atan(sin(turned), cos(turned));
  float toRim = (1.0 - vRim) * r / max(vRim, 0.001);
  float toSide = (uHalf - abs(a)) * r;
  float border = min(toRim, toSide);
  float light = texture2D(uKfGrid, (vAt.xz - uKfXform.xy) * uKfXform.zw).r;
  float seen = smoothstep(uKfBands.x - 0.02, uKfBands.x + 0.02, light);

  float outline = line(border, mix(0.055, 0.085, uAlerted));
  float second = line(abs(border - 0.17), 0.035) * uAlerted;
  float hatch = step(0.84, fract((vAt.x + vAt.z) * 2.3)) * (1.0 - uAlerted) * mix(0.035, 0.12, seen);
  vec3 color = mix(BONE, COPPER, uAlerted);
  float alpha = max(outline * mix(0.66, 0.92, uAlerted) + second * 0.75, hatch);

  // The front: only towards the hero, only while the meter is between empty and full.
  float front = uFill * uHero;
  float window = 1.0 - smoothstep(0.2, 0.27, abs(a - uHeroAngle));
  float live = step(0.015, uFill) * (1.0 - uAlerted) * window;
  float edge = line(abs(r - front), 0.09) * live;
  float trail = step(r, front) * live * step(0.6, fract((vAt.x + vAt.z) * 4.6)) * 0.45;
  float spoke = line(abs(a - uHeroAngle) * r, 0.03) * step(r, front) * live * 0.7;
  float copper = max(edge * 0.98, max(trail, spoke));
  color = mix(color, COPPER, step(alpha, copper));
  alpha = max(alpha, copper) * smoothstep(0.3, 0.8, r) * uAlpha;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

interface Cone {
  mesh: Mesh;
  positions: Float32Array;
  material: ShaderMaterial;
  actorId: number;
  alpha: number;
  /** Where the outline was last traced from; NaN when the walls or the watcher changed. */
  x: number;
  z: number;
  facing: number;
}

export class VisionCones {
  private readonly cones: Cone[] = [];
  private readonly high: Rect[] = [];
  /** The walls one cone can reach at all. */
  private readonly near: Rect[] = [];
  private levelId = '';
  private readonly wanted: { actor: ActorView; d: number }[] = [];
  private readonly from: Vec2 = { x: 0, z: 0 };
  private readonly to: Vec2 = { x: 0, z: 0 };

  constructor(
    private readonly content: ContentIndex,
    grid: GridUniforms,
  ) {
    const index = new Uint16Array(RAYS * 3);
    for (let i = 0; i < RAYS; i++) index.set([0, i + 1, i + 2], i * 3);
    for (let i = 0; i < POOL; i++) {
      const geometry = new BufferGeometry();
      const positions = new Float32Array((RAYS + 2) * 3);
      // The eyes are vertex 0; every other vertex lies on the far edge.
      const rim = new Float32Array(RAYS + 2).fill(1, 1);
      geometry.setAttribute('position', new BufferAttribute(positions, 3));
      geometry.setAttribute('rim', new BufferAttribute(rim, 1));
      geometry.setIndex(new BufferAttribute(index, 1));
      const material = new ShaderMaterial({
        uniforms: {
          ...grid,
          uEye: { value: new Vector2() },
          uFacing: { value: 0 },
          uHalf: { value: 1 },
          uFill: { value: 0 },
          uAlerted: { value: 0 },
          uHero: { value: 1 },
          uHeroAngle: { value: 0 },
          uAlpha: { value: 0 },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: 2,
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      mesh.visible = false;
      this.cones.push({ mesh, positions, material, actorId: -1, alpha: 0, x: NaN, z: NaN, facing: NaN });
    }
  }

  get meshes(): Mesh[] {
    return this.cones.map((c) => c.mesh);
  }

  update(view: WorldView, alpha: number, dtMs: number): void {
    // A shutter opening takes a wall away: count the blockers as well as the room.
    const room = `${view.level.id}:${view.level.blockers.length}`;
    if (room !== this.levelId) {
      this.levelId = room;
      this.high.length = 0;
      for (const blocker of view.level.blockers) if (blocker.height === 'high') this.high.push(blocker.rect);
      for (const cone of this.cones) {
        cone.actorId = -1;
        cone.x = NaN;
      }
    }
    this.pick(view);
    for (const cone of this.cones) {
      const actor = this.wanted.find((w) => w.actor.id === cone.actorId)?.actor;
      cone.alpha = Math.max(0, Math.min(1, cone.alpha + (actor ? dtMs : -dtMs) / 180));
      if (!actor && cone.alpha <= 0) cone.actorId = -1;
    }
    for (const { actor } of this.wanted) {
      let cone = this.cones.find((c) => c.actorId === actor.id);
      if (!cone) {
        cone = this.cones.find((c) => c.actorId < 0);
        if (cone) {
          cone.actorId = actor.id;
          cone.x = NaN;
        }
      }
      if (cone) this.shape(cone, actor, view.player.pos, alpha);
    }
    for (const cone of this.cones) {
      cone.mesh.visible = cone.alpha > 0.01;
      cone.material.uniforms.uAlpha!.value = cone.alpha;
    }
  }

  private pick(view: WorldView): void {
    this.wanted.length = 0;
    const player = view.player.pos;
    for (const actor of view.actors) {
      if (!actor.alive) continue;
      const d = Math.hypot(actor.pos.x - player.x, actor.pos.z - player.z);
      if (d < NEAR_M || (actor.awareness !== 'unaware' && d < 22)) this.wanted.push({ actor, d });
    }
    this.wanted.sort((a, b) => Number(b.actor.awareness !== 'unaware') - Number(a.actor.awareness !== 'unaware') || a.d - b.d);
    if (this.wanted.length > POOL) this.wanted.length = POOL;
  }

  /** Walks the far edge ray by ray and stops each at the first wall. */
  private trace(cone: Cone, actor: ActorView, x: number, z: number, half: number, vision: EnemyDef['vision']): void {
    cone.x = x;
    cone.z = z;
    cone.facing = actor.facing;
    const y = actor.height + DECAL_Y - 0.01;
    this.from.x = x;
    this.from.z = z;
    const reach = Math.max(vision.focusRange, vision.peripheralRange);
    this.near.length = 0;
    for (const rect of this.high) {
      const dx = Math.max(rect.x - x, 0, x - rect.x - rect.w);
      const dz = Math.max(rect.z - z, 0, z - rect.z - rect.d);
      if (dx * dx + dz * dz <= reach * reach) this.near.push(rect);
    }
    const { positions } = cone;
    positions[0] = x;
    positions[1] = y;
    positions[2] = z;
    for (let i = 0; i <= RAYS; i++) {
      const rel = -half + (2 * half * i) / RAYS;
      const range = Math.abs(rel) <= (vision.focusDeg * DEG2RAD) / 2 ? vision.focusRange : vision.peripheralRange;
      const dx = Math.sin(actor.facing + rel);
      const dz = Math.cos(actor.facing + rel);
      this.to.x = x + dx * range;
      this.to.z = z + dz * range;
      let hit = 1;
      for (const rect of this.near) {
        const entry = segmentRectEntry(this.from, this.to, rect);
        if (entry !== null && entry < hit) hit = entry;
      }
      const length = range * hit;
      const at = (i + 1) * 3;
      positions[at] = x + dx * length;
      positions[at + 1] = y;
      positions[at + 2] = z + dz * length;
    }
    const attributes = cone.mesh.geometry.attributes;
    attributes.position!.needsUpdate = true;
  }

  private shape(cone: Cone, actor: ActorView, hero: Readonly<Vec2>, alpha: number): void {
    const vision = this.content.actorDef(actor.defId).vision;
    const half = (Math.max(vision.peripheralDeg, vision.focusDeg) * DEG2RAD) / 2;
    const x = lerp(actor.prevPos.x, actor.pos.x, alpha);
    const z = lerp(actor.prevPos.z, actor.pos.z, alpha);
    // A watcher standing still keeps its outline.
    if (cone.x !== x || cone.z !== z || cone.facing !== actor.facing) this.trace(cone, actor, x, z, half, vision);
    const u = cone.material.uniforms;
    (u.uEye!.value as Vector2).set(x, z);
    u.uFacing!.value = actor.facing;
    u.uHalf!.value = half;
    u.uFill!.value = actor.suspicion;
    u.uAlerted!.value = actor.awareness === 'alerted' || actor.awareness === 'startled' ? 1 : 0;
    u.uHero!.value = Math.hypot(hero.x - x, hero.z - z);
    u.uHeroAngle!.value = angleDiff(actor.facing, Math.atan2(hero.x - x, hero.z - z));
  }

  dispose(): void {
    for (const cone of this.cones) {
      cone.mesh.geometry.dispose();
      cone.material.dispose();
    }
  }
}
