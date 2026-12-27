/**
 * The foundry's own voice (v2). Each forge hammer draws the floor it covers: the head lifts and the
 * circle gathers, it falls and the circle holds, hatched, for as long as a step goes unheard under it.
 * A sound swallowed by a copper mouth is seen running down the gutter to the other one.
 */
import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import type { Puffs } from './puffs';
import { Ribbon } from './ribbon';
import { Ring, rings, type Ripples, type RingLook } from './rings';
import { restOf, type Scenery } from './scenery';

const HAMMERS = 3;
const PULSES = 4;
const PULSE_MS = 420;
/** The head is in the air this long before the blow (balance.late.sound.hammerRaiseMs). */
const RAISE_MS = 600;
const LIFT_RAD = 1.05;
const STEEL = 0xc7dadb;
const EAR_M = 5;
const PITCH = new Vector3(1, 0, 0);

interface Hammer {
  zone: Ring;
  inner: Ring;
  /** Time left of the cover, and its whole length. */
  coverMs: number;
  windowMs: number;
  node: Object3D | null;
  rest: Quaternion;
}

export class Forge {
  readonly root = new Group();
  private readonly hammers: Hammer[] = Array.from({ length: HAMMERS }, () => ({
    zone: new Ring(STEEL, 2),
    inner: new Ring(STEEL, 3),
    coverMs: 0,
    windowMs: 1,
    node: null,
    rest: new Quaternion(),
  }));
  private readonly mouths = rings(4, STEEL, 3);
  private readonly pulses = Array.from({ length: PULSES }, () => {
    const ribbon = new Ribbon(18, 0xf2ead2);
    ribbon.mesh.renderOrder = 8;
    return { ribbon, age: PULSE_MS };
  });
  private nextPulse = 0;
  private readonly look: RingLook = {};
  private readonly tip = new Quaternion();
  private time = 0;
  private version = -1;

  constructor(
    private readonly ripples: Ripples,
    private readonly puffs: Puffs,
  ) {
    for (const h of this.hammers) this.root.add(h.zone.mesh, h.inner.mesh);
    for (const m of this.mouths) this.root.add(m.mesh);
    for (const p of this.pulses) this.root.add(p.ribbon.mesh);
  }

  handle(event: SimEvent, view: WorldView): void {
    if (event.type === 'hammer:strike') {
      const index = view.hammers?.findIndex((h) => h.id === event.hammerId) ?? -1;
      const slot = this.hammers[index];
      if (slot) slot.coverMs = slot.windowMs = event.windowMs;
      const y = heightAt(view.level, event.pos);
      this.ripples.spawn(event.pos.x, y, event.pos.z, 0.4, event.radius, 420, 0.7, STEEL, 0.16);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        this.puffs.emit(event.pos.x + Math.sin(a) * 0.5, y + 0.2, event.pos.z + Math.cos(a) * 0.5, 0x8b9a9a, 0.7, 650, Math.sin(a) * 2.2, 0.15, Math.cos(a) * 2.2, 0.55);
      }
    } else if (event.type === 'hammer:broken') {
      const y = heightAt(view.level, event.pos);
      for (let i = 0; i < 9; i++) this.puffs.emit(event.pos.x + (i % 3) * 0.3 - 0.3, y + 0.3 + i * 0.12, event.pos.z, 0x6d7a7c, 0.8, 900 + i * 70, (i % 2 ? 1 : -1) * 0.6, 0.5, 0, 0.7);
      this.ripples.spawn(event.pos.x, y, event.pos.z, 0.5, 3, 700, 0.6, STEEL, 0.1, 18);
    } else if (event.type === 'sound' && event.via !== undefined) {
      const conduit = view.level.conduits?.find((c) => c.id === event.via);
      if (!conduit) return;
      const out = event.pos;
      const aFar = Math.hypot(conduit.a.x - out.x, conduit.a.z - out.z) > Math.hypot(conduit.b.x - out.x, conduit.b.z - out.z);
      const from = aFar ? conduit.a : conduit.b;
      const pulse = this.pulses[this.nextPulse]!;
      this.nextPulse = (this.nextPulse + 1) % PULSES;
      pulse.age = 0;
      const points = pulse.ribbon.points;
      points.forEach((p, i) => {
        const k = i / (points.length - 1);
        const x = from.x + (out.x - from.x) * k;
        const z = from.z + (out.z - from.z) * k;
        p.set(x, heightAt(view.level, { x, z }) + 0.24, z);
      });
      this.ripples.spawn(from.x, heightAt(view.level, from), from.z, 1.1, 0.25, 260, 0.75, STEEL, 0.08);
      for (let i = 0; i < 2; i++) {
        this.ripples.spawn(out.x, heightAt(view.level, out), out.z, 0.3, 1.9, 480, 0.7, STEEL, 0.08, 0, PULSE_MS * 0.7 + i * 130);
      }
    }
  }

  update(view: WorldView, scenery: Scenery, forward: Vector3, dtMs: number): void {
    this.time += dtMs / 1000;
    if (scenery.version !== this.version) {
      this.version = scenery.version;
      for (const slot of this.hammers) slot.node = null;
    }
    for (let i = 0; i < HAMMERS; i++) this.hammer(this.hammers[i]!, view, scenery, i, dtMs);
    this.ears(view);
    for (const pulse of this.pulses) {
      pulse.age += dtMs;
      const t = pulse.age / PULSE_MS;
      pulse.ribbon.mesh.visible = t < 1;
      if (t >= 1) continue;
      const u = pulse.ribbon.uniforms;
      u.uHead.value = t * 1.25;
      u.uTail.value = 0.3;
      u.uAlpha.value = 1;
      pulse.ribbon.commit(0.3, forward, 0.2);
    }
  }

  private hammer(slot: Hammer, view: WorldView, scenery: Scenery, index: number, dtMs: number): void {
    const hammer = view.hammers?.[index];
    if (!hammer || hammer.broken) {
      slot.zone.hide();
      slot.inner.hide();
      return;
    }
    slot.coverMs = Math.max(0, slot.coverMs - dtMs);
    const floor = heightAt(view.level, hammer.pos);
    const lift = hammer.msToStrike <= RAISE_MS ? 1 - hammer.msToStrike / RAISE_MS : 0;
    this.swing(slot, scenery, hammer.id, lift);
    const cover = slot.coverMs / slot.windowMs;
    const { x, z } = hammer.pos;
    if (cover > 0) {
      // Covered: a solid rim over a hatched floor; in the last third it starts to come apart.
      const ending = Math.max(0, 1 - cover * 3);
      this.look.width = 0.11;
      this.look.dashes = ending > 0 ? 26 : 0;
      this.look.gap = ending * 0.7;
      this.look.turn = 0;
      this.look.fill = 0.2 - ending * 0.12;
      slot.zone.show(x, floor, z, hammer.radius, hammer.masking ? 0.6 : 0.4, this.look);
      slot.inner.hide();
      return;
    }
    this.look.width = 0.05 + lift * 0.05;
    this.look.dashes = 36;
    // The dashes close as the head goes up.
    this.look.gap = 0.62 * (1 - lift);
    this.look.turn = this.time * 0.01;
    this.look.fill = 0;
    slot.zone.show(x, floor, z, hammer.radius, 0.24 + lift * 0.36, this.look);
    if (lift <= 0) slot.inner.hide();
    else {
      this.look.dashes = 0;
      this.look.width = 0.09;
      slot.inner.show(x, floor, z, hammer.radius * (1 - lift) + 0.5, 0.25 + lift * 0.45, this.look);
    }
  }

  /** Raises the modelled head about its pivot; it hangs a moment and drops. */
  private swing(slot: Hammer, scenery: Scenery, id: string, lift: number): void {
    if (!slot.node) {
      slot.node = scenery.get(`hammer/${id}`) ?? null;
      if (!slot.node) return;
      slot.rest.copy(restOf(slot.node).quaternion);
    }
    const up = lift < 0.78 ? 1 - (1 - lift / 0.78) ** 2 : 1 - ((lift - 0.78) / 0.22) ** 2;
    this.tip.setFromAxisAngle(PITCH, -LIFT_RAD * Math.max(0, up));
    slot.node.quaternion.multiplyQuaternions(this.tip, slot.rest);
  }

  /** Near either mouth, both are ringed: the one is the other's ear. */
  private ears(view: WorldView): void {
    let used = 0;
    const player = view.player.pos;
    for (const conduit of view.level.conduits ?? []) {
      const near = Math.min(Math.hypot(conduit.a.x - player.x, conduit.a.z - player.z), Math.hypot(conduit.b.x - player.x, conduit.b.z - player.z));
      if (near > EAR_M || used + 2 > this.mouths.length) continue;
      for (const end of [conduit.a, conduit.b]) {
        const breathe = 0.5 + 0.5 * Math.sin(this.time * 3 - used);
        this.look.width = 0.05;
        this.look.dashes = 8;
        this.look.gap = 0.35;
        this.look.turn = this.time * 0.05;
        this.look.fill = 0;
        this.mouths[used++]!.show(end.x, heightAt(view.level, end), end.z, 0.72 + breathe * 0.06, 0.4 * Math.min(1, (EAR_M - near) / 1.5), this.look);
      }
    }
    for (let i = used; i < this.mouths.length; i++) this.mouths[i]!.hide();
  }

  clear(): void {
    for (const slot of this.hammers) {
      slot.coverMs = 0;
      slot.node = null;
      slot.zone.hide();
      slot.inner.hide();
    }
    for (const pulse of this.pulses) {
      pulse.age = PULSE_MS;
      pulse.ribbon.mesh.visible = false;
    }
    for (const m of this.mouths) m.hide();
  }

  dispose(): void {
    for (const slot of this.hammers) {
      slot.zone.dispose();
      slot.inner.dispose();
    }
    for (const m of this.mouths) m.dispose();
    for (const p of this.pulses) p.ribbon.dispose();
  }
}
