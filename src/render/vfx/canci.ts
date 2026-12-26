/**
 * Çancı's tells (v2). It hears, it does not see: rings closing on it mean it is about to listen, and
 * the circle on the thief's own feet is calm while he is still and jagged while he moves. Its wave is
 * a ring that travels as fast as it hurts; dazed, it wears a broken halo.
 */
import { Group, type Vector3 } from 'three';
import { lerp } from '../../core/math';
import type { ContentIndex } from '../../sim/contracts/content';
import type { SimEvent } from '../../sim/contracts/events';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import { Ring, rings, type Ripples, type RingLook } from './rings';

const WAVES = 4;
const HEARD = 0xdfe6dd;
const HURT = 0xd0713c;

interface Wave {
  ring: Ring;
  trail: Ring;
  x: number;
  y: number;
  z: number;
  radius: number;
  max: number;
  speed: number;
}

export class BellMasterTells {
  readonly root = new Group();
  private readonly waves: Wave[] = Array.from({ length: WAVES }, () => ({
    ring: new Ring(HURT, 4),
    trail: new Ring(HEARD, 3),
    x: 0,
    y: 0,
    z: 0,
    radius: 0,
    max: 0,
    speed: 0,
  }));
  private readonly closing = rings(2, HEARD, 4);
  private readonly ear = new Ring(HEARD, 6);
  private readonly mark = new Ring(HURT, 4);
  private readonly halo = new Ring(HEARD, 7);
  private readonly stunned = new Ring(HEARD, 3);
  private readonly look: RingLook = {};
  private readonly graceMs: number;
  private markMs = 0;
  private dazedId = -1;
  private nextWave = 0;
  private time = 0;

  constructor(
    content: ContentIndex,
    private readonly ripples: Ripples,
  ) {
    this.graceMs = content.balance.late.canci.listenGraceMs;
    for (const w of this.waves) this.root.add(w.ring.mesh, w.trail.mesh);
    for (const r of this.singles()) this.root.add(r.mesh);
  }

  private singles(): Ring[] {
    return [...this.closing, this.ear, this.mark, this.halo, this.stunned];
  }

  handle(event: SimEvent, view: WorldView): void {
    if (event.type === 'wave:started') {
      const wave = this.waves[this.nextWave]!;
      this.nextWave = (this.nextWave + 1) % WAVES;
      wave.x = event.pos.x;
      wave.z = event.pos.z;
      wave.y = heightAt(view.level, event.pos);
      wave.radius = 0.2;
      wave.max = event.radius;
      wave.speed = event.speed;
    } else if (event.type === 'listen:struck') {
      const y = heightAt(view.level, event.pos);
      this.ripples.spawn(event.pos.x, y, event.pos.z, 3, 0.4, 260, 0.95, HURT, 0.2);
      this.ripples.spawn(event.pos.x, y, event.pos.z, 0.4, 2.2, 420, 0.8, HURT, 0.12, 10, 240);
    } else if (event.type === 'charge:aimed') {
      // Where the rush ends, so that a step aside can be judged.
      this.mark.mesh.position.set(event.to.x, 0, event.to.z);
      this.mark.mesh.position.y = heightAt(view.level, event.to);
      this.markMs = 700;
    } else if (event.type === 'boss:mechanic' && (event.mechanicId === 'bell-bait' || event.mechanicId === 'self-toll')) {
      this.dazedId = event.stage === 'start' ? event.actorId : -1;
    }
  }

  update(view: WorldView, feet: Vector3, alpha: number, dtMs: number): void {
    this.time += dtMs / 1000;
    let listener: ActorView | undefined;
    let dazed: ActorView | undefined;
    for (const actor of view.actors) {
      if (actor.alive && actor.action?.id === 'canci-listen') listener = actor;
      if (actor.alive && actor.id === this.dazedId) dazed = actor;
    }
    this.listening(view, listener, feet);
    this.travel(dtMs);

    this.markMs = Math.max(0, this.markMs - dtMs);
    if (this.markMs <= 0) this.mark.hide();
    else {
      const p = this.mark.mesh.position;
      this.look.width = 0.12;
      this.look.dashes = 6;
      this.look.gap = 0.3;
      this.look.turn = this.time * 0.15;
      this.look.fill = 0.4;
      this.mark.show(p.x, p.y - 0.035, p.z, 0.75, 0.8 * Math.min(1, this.markMs / 250), this.look);
    }

    if (!dazed) {
      this.halo.hide();
      this.stunned.hide();
      return;
    }
    const x = lerp(dazed.prevPos.x, dazed.pos.x, alpha);
    const z = lerp(dazed.prevPos.z, dazed.pos.z, alpha);
    this.look.width = 0.12;
    this.look.dashes = 3;
    this.look.gap = 0.4;
    this.look.turn = this.time * 0.55;
    this.look.fill = 0;
    this.halo.show(x, dazed.height + 2.9 + Math.sin(this.time * 5) * 0.06, z, 0.62, 0.9, this.look);
    this.look.width = 0.07;
    this.look.dashes = 12;
    this.look.gap = 0.55;
    this.look.turn = -this.time * 0.08;
    this.stunned.show(x, dazed.height, z, dazed.radius + 0.55, 0.6, this.look);
  }

  private listening(view: WorldView, actor: ActorView | undefined, feet: Vector3): void {
    const action = actor?.action;
    if (!actor || !action || action.phase === 'recover') {
      this.closing.forEach((r) => r.hide());
      this.ear.hide();
      return;
    }
    const grace = Math.min(1, action.elapsedMs / this.graceMs);
    this.closing.forEach((ring, i) => {
      const t = (action.elapsedMs / 620 + i * 0.5) % 1;
      this.look.width = 0.1;
      this.look.dashes = 0;
      this.look.fill = 0;
      ring.show(actor.pos.x, actor.height, actor.pos.z, lerp(5.5, 0.9, t), 0.55 * t, this.look);
    });
    // Its ear is on him: calm and whole while he stands, broken and hot the moment he moves.
    const masked = view.hammers?.some((h) => h.masking) ?? false;
    const moving = !masked && Math.hypot(view.player.velocity.x, view.player.velocity.z) > 0.2;
    this.ear.color.setHex(moving ? HURT : HEARD);
    this.look.width = moving ? 0.13 : 0.08;
    this.look.dashes = moving ? 9 : 0;
    this.look.gap = 0.45;
    this.look.turn = moving ? this.time * 1.2 : 0;
    this.look.fill = 0;
    const throb = moving ? Math.abs(Math.sin(this.time * 17)) * 0.14 : 0;
    this.ear.show(feet.x, feet.y, feet.z, lerp(1.7, 0.85, grace) + throb, 0.35 + grace * 0.55, this.look);
  }

  private travel(dtMs: number): void {
    for (const wave of this.waves) {
      if (wave.speed <= 0) continue;
      wave.radius += (wave.speed * dtMs) / 1000;
      const left = 1 - wave.radius / wave.max;
      if (left <= 0) {
        wave.speed = 0;
        wave.ring.hide();
        wave.trail.hide();
        continue;
      }
      const alpha = Math.min(1, left * 2.5);
      this.look.width = 0.3;
      this.look.dashes = 0;
      this.look.fill = 0;
      wave.ring.show(wave.x, wave.y, wave.z, wave.radius, 0.85 * alpha, this.look);
      this.look.width = 0.07;
      wave.trail.show(wave.x, wave.y, wave.z, Math.max(0.1, wave.radius - 0.55), 0.5 * alpha, this.look);
    }
  }

  clear(): void {
    this.dazedId = -1;
    this.markMs = 0;
    for (const w of this.waves) {
      w.speed = 0;
      w.ring.hide();
      w.trail.hide();
    }
    for (const r of this.singles()) r.hide();
  }

  dispose(): void {
    for (const w of this.waves) {
      w.ring.dispose();
      w.trail.dispose();
    }
    for (const r of this.singles()) r.dispose();
  }
}
