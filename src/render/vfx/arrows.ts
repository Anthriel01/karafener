/** Projectiles in flight and stuck: ember arrow, crossbow bolt and the boss's thrown lantern. */
import { AdditiveBlending, Group, Sprite, SpriteMaterial, Vector3, type Object3D } from 'three';
import { clamp, lerp } from '../../core/math';
import type { ContentIndex } from '../../sim/contracts/content';
import type { ProjectileView, WorldView } from '../../sim/contracts/view';
import { Ribbon } from './ribbon';
import { glowTexture } from './textures';

const POOL = 8;
const TRAIL = 14;
const LOB_M = 1.5;
const BOLT_TRAIL = 0x9fb4b8;

interface Slot {
  group: Group;
  arrow: Object3D;
  lantern: Object3D;
  /** Flight time of a lobbed thing, ms; 0 for straight shots. */
  flightMs: number;
  age: number;
  color: number;
  ember: Sprite;
  trail: Ribbon;
  id: number;
  fade: number;
}

export class Arrows {
  readonly root = new Group();
  private readonly slots: Slot[] = [];
  private time = 0;
  private readonly head = new Vector3();

  /** `model` is the arrow mesh, pointing along +z. */
  constructor(
    private readonly content: ContentIndex,
    model: Object3D,
    lanternProp: Object3D,
  ) {
    for (let i = 0; i < POOL; i++) {
      const group = new Group();
      const arrow = model.clone(true);
      const lantern = lanternProp.clone(true);
      group.add(arrow, lantern);
      const ember = new Sprite(
        new SpriteMaterial({ map: glowTexture(), color: 0xffa845, transparent: true, blending: AdditiveBlending, depthWrite: false }),
      );
      ember.position.z = 0.34;
      group.add(ember);
      const trail = new Ribbon(TRAIL, 0xf09a3c);
      group.visible = false;
      this.slots.push({ group, arrow, lantern, ember, trail, id: -1, fade: 0, flightMs: 0, age: 0, color: 0xf09a3c });
      this.root.add(group, trail.mesh);
    }
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.id = -1;
      slot.fade = 0;
      slot.group.visible = slot.trail.mesh.visible = false;
    }
  }

  update(view: WorldView, alpha: number, forward: Vector3, dtMs: number): void {
    this.time += dtMs / 1000;
    for (const slot of this.slots) {
      if (slot.id >= 0 && !view.projectiles.some((p) => p.id === slot.id)) {
        slot.id = -1;
        slot.group.visible = false;
      }
    }
    for (const projectile of view.projectiles) {
      let slot = this.slots.find((s) => s.id === projectile.id);
      const x = lerp(projectile.prevPos.x, projectile.pos.x, alpha);
      const z = lerp(projectile.prevPos.z, projectile.pos.z, alpha);
      const floor = view.player.height;
      if (!slot) {
        slot = this.slots.find((s) => s.id < 0 && s.fade <= 0) ?? this.slots.find((s) => s.id < 0);
        if (!slot) continue;
        this.arm(slot, view, projectile);
        for (const p of slot.trail.points) p.set(x, projectile.height, z);
      }
      slot.age += dtMs;
      const lob = slot.flightMs > 0 ? Math.sin(Math.PI * Math.min(1, slot.age / slot.flightMs)) * LOB_M : 0;
      // A lobbed lantern comes down to the floor; a spent arrow noses into it.
      const sink = slot.flightMs > 0 ? Math.min(1, slot.age / slot.flightMs) * (projectile.height - 0.3) : 0;
      const height = floor + (projectile.stuck ? 0.22 : projectile.height + lob - sink);
      slot.group.visible = true;
      slot.group.position.set(x, height, z);
      slot.group.rotation.set(projectile.stuck ? 0.65 : 0, projectile.facing, 0);
      if (slot.flightMs > 0) slot.lantern.rotation.set(slot.age / 110, 0, slot.age / 170);
      const flicker = 1 + Math.sin(this.time * 23 + slot.id) * 0.14;
      const glow = slot.flightMs > 0 ? 1.3 : projectile.defId === 'ember-arrow' ? (projectile.stuck ? 0.75 : 0.55) : 0;
      slot.ember.visible = glow > 0;
      slot.ember.scale.setScalar(glow * flicker);
      slot.fade = projectile.stuck ? Math.max(0, slot.fade - dtMs / 200) : 1;
    }
    for (const slot of this.slots) {
      if (slot.id < 0) slot.fade = Math.max(0, slot.fade - dtMs / 160);
      slot.trail.mesh.visible = slot.fade > 0.01;
      if (!slot.trail.mesh.visible) continue;
      const points = slot.trail.points;
      if (slot.id >= 0 && dtMs > 0) {
        for (let i = 0; i < points.length - 1; i++) points[i]!.copy(points[i + 1]!);
        points[points.length - 1]!.copy(this.head.copy(slot.group.position));
      }
      slot.trail.uniforms.uHead.value = 1;
      slot.trail.uniforms.uTail.value = 1;
      slot.trail.uniforms.uColor.value.setHex(slot.color);
      slot.trail.uniforms.uAlpha.value = slot.fade * (slot.color === BOLT_TRAIL ? 0.45 : 0.9);
      slot.trail.commit(0.11, forward, 0.2);
    }
  }

  private arm(slot: Slot, view: WorldView, projectile: ProjectileView): void {
    const def = this.content.projectiles.get(projectile.defId);
    const lobbed = def.splashRadius !== undefined;
    slot.id = projectile.id;
    slot.age = 0;
    slot.arrow.visible = !lobbed;
    slot.lantern.visible = lobbed;
    slot.ember.position.z = lobbed ? 0 : 0.34;
    slot.color = projectile.defId === 'crossbow-bolt' ? BOLT_TRAIL : 0xf09a3c;
    slot.flightMs = 0;
    if (!lobbed) return;
    // Same reckoning as the thrower's: it aimed at its last trace of the player.
    const owner = view.actors.find((a) => a.id === projectile.ownerId);
    const target = owner?.lastKnown ?? view.player.pos;
    const range = clamp(Math.hypot(target.x - projectile.pos.x, target.z - projectile.pos.z), 1, def.maxRange);
    slot.flightMs = (range / def.speed) * 1000;
  }

  dispose(): void {
    for (const slot of this.slots) {
      slot.ember.material.dispose();
      slot.trail.dispose();
    }
  }
}
