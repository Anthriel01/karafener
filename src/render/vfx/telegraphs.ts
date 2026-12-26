/**
 * Ground shapes for attacks, one per AttackDef shape. Every one starts at the attacker's body,
 * fills with the windup, flashes while active and fades in recovery. Delayed ground hazards (oil)
 * get their own shape where they will go off.
 */
import { Color } from 'three';
import { segmentRectEntry } from '../../core/geometry';
import { clamp, lerp, type Vec2 } from '../../core/math';
import type { SimEvent } from '../../sim/contracts/events';
import type { LevelDef } from '../../sim/contracts/level';
import type { AttackDef, ContentIndex } from '../../sim/contracts/content';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import { decal, decalMaterial, DECAL_Y } from './ground';

const POOL = 8;
/** The stolen shadow's blade or bolt: announced by an event, not carried by an actor. */
const ECHOES = 3;
const BOLT_M = 9;
const HAZARDS = 4;
const HAZARD_FLASH_MS = 260;

const FRAGMENT = `
uniform int uShape;       // 0 arc, 1 circle, 2 line
uniform float uExtent;    // half size of the quad, metres
uniform float uRange;     // arc range, circle radius, line length
uniform float uSpread;    // arc half angle, line half width
uniform float uOffset;    // circle centre ahead of the body
uniform float uFill;
uniform float uFlash;
uniform float uAlpha;
uniform vec3 uColor;
uniform vec3 uHot;
void main() {
  vec2 p = vLocal * uExtent;   // x right, y ahead (metres)
  float d;                     // signed distance, negative inside
  float along;                 // 0 at the body, 1 at the far edge
  if (uShape == 0) {
    float r = length(p);
    float a = abs(atan(p.x, p.y));
    float side = (a - uSpread) * r;
    d = max(r - uRange, side);
    along = r / uRange;
  } else if (uShape == 1) {
    vec2 c = p - vec2(0.0, uOffset);
    d = length(c) - uRange;
    along = length(c) / uRange;
    // A wedge ties an offset circle back to the body that casts it.
    if (uOffset > 0.01 && d > 0.0 && p.y > 0.0 && p.y < uOffset) {
      float w = mix(0.18, uRange * 0.7, p.y / uOffset);
      float wd = abs(p.x) - w;
      if (wd < 0.0) { d = wd; along = p.y / (uOffset + uRange) * 0.4; }
    }
  } else {
    d = max(abs(p.x) - uSpread, max(-p.y, p.y - uRange));
    along = p.y / uRange;
  }
  if (d > 0.02) discard;
  float edge = 1.0 - smoothstep(0.025, 0.07, abs(d));
  float filled = 1.0 - smoothstep(uFill - 0.03, uFill + 0.01, along);
  float front = (1.0 - smoothstep(0.0, 0.07, abs(along - uFill))) * step(uFill, 0.995);
  // Diagonal engraving, so the shape reads by pattern as well as by colour.
  float hatch = step(0.62, fract((p.x + p.y) * 3.2));
  float alpha = edge * 0.85 + filled * (0.17 + 0.09 * hatch) + front * 0.5 + 0.06;
  vec3 color = mix(uColor, uHot, max(uFlash, front));
  alpha = mix(alpha, 0.75, uFlash * 0.8);
  gl_FragColor = vec4(color, alpha * uAlpha);
  #include <colorspace_fragment>
}
`;

interface Slot {
  mesh: ReturnType<typeof decal>;
  uniforms: ReturnType<typeof createUniforms>;
}

const createUniforms = () => ({
  uShape: { value: 0 },
  uExtent: { value: 1 },
  uRange: { value: 1 },
  uSpread: { value: 1 },
  uOffset: { value: 0 },
  uFill: { value: 0 },
  uFlash: { value: 0 },
  uAlpha: { value: 0 },
  uColor: { value: new Color(0xb0602f) },
  uHot: { value: new Color(0xffd08a) },
});

export class Telegraphs {
  private readonly slots: Slot[] = Array.from({ length: POOL }, () => {
    const uniforms = createUniforms();
    return { mesh: decal(decalMaterial(FRAGMENT, uniforms), 5), uniforms };
  });
  private readonly hazards = Array.from({ length: HAZARDS }, () => {
    const uniforms = createUniforms();
    uniforms.uShape.value = 1;
    uniforms.uColor.value.setHex(0x7a4a22);
    return { mesh: decal(decalMaterial(FRAGMENT, uniforms), 4), uniforms, age: Infinity, delay: 0 };
  });
  private readonly echoes = Array.from({ length: ECHOES }, () => {
    const uniforms = createUniforms();
    return { mesh: decal(decalMaterial(FRAGMENT, uniforms), 5), uniforms, age: Infinity, windup: 1, active: 0 };
  });
  readonly meshes = [...this.slots, ...this.hazards, ...this.echoes].map((s) => s.mesh);
  private nextEcho = 0;
  private nextHazard = 0;
  private readonly from: Vec2 = { x: 0, z: 0 };
  private readonly to: Vec2 = { x: 0, z: 0 };

  /** 1, or less when the player asked for fewer flashes. */
  flashScale = 1;

  constructor(private readonly content: ContentIndex) {}

  handle(event: SimEvent, height: number): void {
    if (event.type === 'shadow:attack') return this.echo(event.pos, event.facing, event.attackId, height);
    if (event.type !== 'hazard:placed') return;
    const slot = this.hazards[this.nextHazard]!;
    this.nextHazard = (this.nextHazard + 1) % HAZARDS;
    slot.age = 0;
    slot.delay = event.delayMs;
    slot.uniforms.uRange.value = event.radius;
    slot.uniforms.uExtent.value = event.radius + 0.1;
    slot.mesh.position.set(event.pos.x, height + DECAL_Y + 0.002, event.pos.z);
    slot.mesh.scale.setScalar((event.radius + 0.1) * 2);
  }

  private echo(pos: Readonly<Vec2>, facing: number, attackId: string, height: number): void {
    const slot = this.echoes[this.nextEcho]!;
    this.nextEcho = (this.nextEcho + 1) % ECHOES;
    const attack = this.content.attacks.has(attackId) ? this.content.attacks.get(attackId) : null;
    const u = slot.uniforms;
    let extent = BOLT_M;
    if (attack?.shape.kind === 'arc') {
      u.uShape.value = 0;
      u.uRange.value = extent = attack.shape.range;
      u.uSpread.value = (attack.shape.angleDeg * Math.PI) / 360;
    } else {
      u.uShape.value = 2;
      u.uRange.value = BOLT_M;
      u.uSpread.value = 0.09;
    }
    u.uExtent.value = extent + 0.1;
    slot.age = 0;
    slot.windup = attack?.windupMs ?? 250;
    slot.active = Math.max(120, attack?.activeMs ?? 0);
    slot.mesh.position.set(pos.x, height + DECAL_Y + 0.004, pos.z);
    slot.mesh.rotation.y = facing;
    slot.mesh.scale.setScalar((extent + 0.1) * 2);
  }

  clear(): void {
    for (const slot of this.hazards) slot.age = Infinity;
    for (const slot of this.echoes) slot.age = Infinity;
  }

  update(view: WorldView, alpha: number, dtMs: number): void {
    for (const slot of this.hazards) {
      slot.age += dtMs;
      const after = slot.age - slot.delay;
      slot.mesh.visible = after < HAZARD_FLASH_MS;
      if (!slot.mesh.visible) continue;
      slot.uniforms.uFill.value = Math.min(1, slot.age / Math.max(1, slot.delay));
      slot.uniforms.uFlash.value = after >= 0 ? this.flashScale : 0;
      slot.uniforms.uAlpha.value = after >= 0 ? 1 - after / HAZARD_FLASH_MS : Math.min(1, slot.age / 90);
    }
    for (const slot of this.echoes) {
      slot.age += dtMs;
      const after = slot.age - slot.windup;
      slot.mesh.visible = after < slot.active + HAZARD_FLASH_MS;
      if (!slot.mesh.visible) continue;
      slot.uniforms.uFill.value = Math.min(1, slot.age / Math.max(1, slot.windup));
      slot.uniforms.uFlash.value = after >= 0 && after < slot.active ? this.flashScale : 0;
      slot.uniforms.uAlpha.value = after >= slot.active ? Math.max(0, 1 - (after - slot.active) / HAZARD_FLASH_MS) : Math.min(1, slot.age / 90);
    }
    let used = 0;
    for (const actor of view.actors) {
      const action = actor.action;
      if (!actor.alive || !action || !this.content.attacks.has(action.id)) continue;
      const slot = this.slots[used];
      if (!slot) break;
      if (this.show(slot, view, actor, this.content.attacks.get(action.id), alpha)) used++;
    }
    for (let i = used; i < POOL; i++) this.slots[i]!.mesh.visible = false;
  }

  /** Fraction of a straight line from the body before a high blocker stops it. */
  private reach(level: LevelDef, actor: ActorView, length: number): number {
    this.from.x = actor.pos.x;
    this.from.z = actor.pos.z;
    this.to.x = actor.pos.x + Math.sin(actor.facing) * length;
    this.to.z = actor.pos.z + Math.cos(actor.facing) * length;
    let hit = 1;
    for (const blocker of level.blockers) {
      if (blocker.height !== 'high') continue;
      const entry = segmentRectEntry(this.from, this.to, blocker.rect);
      if (entry !== null && entry < hit) hit = entry;
    }
    return hit;
  }

  private show(slot: Slot, view: WorldView, actor: ActorView, attack: AttackDef, alpha: number): boolean {
    const action = actor.action!;
    const u = slot.uniforms;
    const shape = attack.shape;
    let extent: number;
    if (shape.kind === 'arc') {
      u.uShape.value = 0;
      u.uRange.value = shape.range;
      u.uSpread.value = (shape.angleDeg * Math.PI) / 360;
      u.uOffset.value = 0;
      extent = shape.range;
    } else if (shape.kind === 'circle') {
      // A handled circle goes off elsewhere; its hazard events draw it there.
      if (attack.handledBy) return false;
      u.uShape.value = 1;
      u.uRange.value = shape.radius;
      u.uOffset.value = shape.offset ?? 0;
      extent = shape.radius + u.uOffset.value;
    } else {
      const splash = shape.kind === 'projectile' ? this.content.projectiles.get(shape.projectile).splashRadius : undefined;
      if (splash !== undefined) {
        // A lobbed thing telegraphs where it will come down.
        const target = actor.lastKnown ?? view.player.pos;
        const distance = Math.hypot(target.x - actor.pos.x, target.z - actor.pos.z);
        u.uShape.value = 1;
        u.uRange.value = splash;
        u.uOffset.value = clamp(distance, attack.minRange ?? 0, attack.maxRange);
        extent = splash + u.uOffset.value;
      } else {
        // A shot telegraphs as its aim line.
        const line = shape.kind === 'line' ? shape : { length: attack.maxRange, width: 0.14 };
        const length = line.length * this.reach(view.level, actor, line.length);
        u.uShape.value = 2;
        u.uRange.value = length;
        u.uSpread.value = line.width / 2;
        u.uOffset.value = 0;
        extent = length;
      }
    }
    extent += 0.1;
    const { windup, active, recover } = action.durations;
    const t = action.elapsedMs;
    u.uExtent.value = extent;
    u.uFill.value = Math.min(1, t / Math.max(1, windup));
    u.uFlash.value = t >= windup && t < windup + active ? this.flashScale : 0;
    u.uAlpha.value = t < windup + active ? Math.min(1, t / 90) : Math.max(0, 1 - (t - windup - active) / Math.max(1, recover * 0.45));
    // A sweeping beam is its own picture once it fires.
    if (attack.handledBy && t >= windup) u.uAlpha.value = 0;
    slot.mesh.position.set(lerp(actor.prevPos.x, actor.pos.x, alpha), actor.height + DECAL_Y + 0.004, lerp(actor.prevPos.z, actor.pos.z, alpha));
    slot.mesh.rotation.y = actor.facing;
    slot.mesh.scale.setScalar(extent * 2);
    slot.mesh.visible = u.uAlpha.value > 0;
    return slot.mesh.visible;
  }
}
