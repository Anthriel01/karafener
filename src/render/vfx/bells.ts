/**
 * Bells (v2). A struck bell swings and sends rings across the floor; a cracked one hangs crooked over
 * a broken circle that closes as it mends. An apprentice raising his handbell shows it first.
 */
import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import type { BellView } from '../../sim/contracts/sound';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import type { Puffs } from './puffs';
import { rings, type Ripples, type RingLook } from './rings';
import { restOf, type Scenery } from './scenery';

const BELLS = 6;
const RINGERS = 3;
const BRONZE = 0xdfe6dd;
const SWING_AXIS = new Vector3(0, 0, 1);

interface Slot {
  node: Object3D | null;
  rest: Quaternion;
  home: Vector3;
  /** Pivot height above the node's origin. */
  hang: number;
  swing: number;
  age: number;
  crackTotal: number;
}

export class Bells {
  readonly root = new Group();
  private readonly slots: Slot[] = Array.from({ length: BELLS }, () => ({
    node: null,
    rest: new Quaternion(),
    home: new Vector3(),
    hang: 1.9,
    swing: 0,
    age: 0,
    crackTotal: 1,
  }));
  private readonly cracks = rings(BELLS, BRONZE, 3);
  private readonly ringers = rings(RINGERS, BRONZE, 5);
  private readonly look: RingLook = {};
  private readonly tip = new Quaternion();
  private version = -1;
  private time = 0;

  constructor(
    private readonly ripples: Ripples,
    private readonly puffs: Puffs,
  ) {
    for (const r of [...this.cracks, ...this.ringers]) this.root.add(r.mesh);
  }

  handle(event: SimEvent, view: WorldView): void {
    if (event.type === 'bell:rung') this.ring(view, event.bellId);
    else if (event.type === 'bell:toll') for (const bell of view.bells ?? []) this.ring(view, bell.id);
    else if (event.type === 'bell:dull') this.knock(view, event.bellId, 0.09, 0.45);
    else if (event.type === 'bell:cracked') {
      const slot = this.knock(view, event.bellId, 0.3, 0);
      if (slot) slot.crackTotal = Math.max(1, event.ms);
      const y = heightAt(view.level, event.pos);
      for (let i = 0; i < 6; i++) this.puffs.emit(event.pos.x + (i % 3) * 0.25 - 0.25, y + 1.4 + i * 0.18, event.pos.z, 0x76868a, 0.55, 800 + i * 90, (i % 2 ? 0.5 : -0.5), -0.3, 0, 0.7);
      this.ripples.spawn(event.pos.x, y, event.pos.z, 0.4, 2.4, 420, 0.8, BRONZE, 0.14, 9);
    } else if (event.type === 'bell:mended') {
      this.knock(view, event.bellId, 0.12, 0);
      this.ripples.spawn(event.pos.x, heightAt(view.level, event.pos), event.pos.z, 2.2, 0.9, 500, 0.8, BRONZE, 0.09);
    } else if (event.type === 'handbell:rung') {
      const y = heightAt(view.level, event.pos);
      for (let i = 0; i < 3; i++) this.ripples.spawn(event.pos.x, y, event.pos.z, 0.4, event.radius, 800, 0.75, BRONZE, 0.11, 0, i * 150);
    }
  }

  private index(view: WorldView, id: string): number {
    return view.bells?.findIndex((b) => b.id === id) ?? -1;
  }

  private knock(view: WorldView, id: string, swing: number, wave: number): Slot | undefined {
    const index = this.index(view, id);
    const slot = this.slots[index];
    const bell = view.bells?.[index];
    if (!slot || !bell) return undefined;
    slot.swing = swing;
    slot.age = 0;
    if (wave > 0) this.ripples.spawn(bell.pos.x, heightAt(view.level, bell.pos), bell.pos.z, 0.5, 1.6, 320, wave, BRONZE, 0.06, 12);
    return slot;
  }

  private ring(view: WorldView, id: string): void {
    const bell = view.bells?.[this.index(view, id)];
    if (!bell) return;
    this.knock(view, id, 0.42, 0);
    const y = heightAt(view.level, bell.pos);
    for (let i = 0; i < 3; i++) this.ripples.spawn(bell.pos.x, y, bell.pos.z, 0.7, 5.5, 900, 0.72, BRONZE, 0.13, 0, i * 190);
  }

  update(view: WorldView, scenery: Scenery, dtMs: number): void {
    this.time += dtMs / 1000;
    if (scenery.version !== this.version) {
      this.version = scenery.version;
      for (const slot of this.slots) slot.node = null;
    }
    // While the old man gathers his mallet to toll them, they already shiver.
    let gathering = false;
    let ringers = 0;
    for (const actor of view.actors) {
      const action = actor.action;
      if (!actor.alive || !action) continue;
      if (action.id === 'canci-toll' && action.phase === 'windup') gathering = true;
      const ring = this.ringers[ringers];
      if (action.id !== 'ring' || action.phase !== 'windup' || !ring) continue;
      // Rings closing on the apprentice: there is this long to stop him.
      const t = Math.min(1, action.elapsedMs / Math.max(1, action.durations.windup));
      const pulse = (action.elapsedMs / 300) % 1;
      this.look.width = 0.07;
      this.look.dashes = 10;
      this.look.gap = 0.55 * (1 - t);
      this.look.turn = this.time * 0.12;
      this.look.fill = 0;
      ring.show(actor.pos.x, actor.height, actor.pos.z, 1.7 - t * 0.9 - pulse * 0.12, 0.35 + t * 0.55, this.look);
      ringers++;
    }
    for (let i = ringers; i < RINGERS; i++) this.ringers[i]!.hide();
    for (let i = 0; i < BELLS; i++) this.bell(this.slots[i]!, this.cracks[i]!, view.bells?.[i], view, scenery, gathering, dtMs);
  }

  private bell(slot: Slot, crack: (typeof this.cracks)[number], bell: BellView | undefined, view: WorldView, scenery: Scenery, gathering: boolean, dtMs: number): void {
    if (!bell) {
      crack.hide();
      return;
    }
    if (!slot.node) {
      const node = scenery.get(`bell/${bell.id}`);
      if (node) {
        slot.node = node;
        slot.rest.copy(restOf(node).quaternion);
        slot.home.copy(restOf(node).position);
        const mesh = node as unknown as { geometry?: { boundingBox: { max: { y: number } } | null; computeBoundingBox(): void } };
        mesh.geometry?.computeBoundingBox();
        slot.hang = (mesh.geometry?.boundingBox?.max.y ?? 1.9) * restOf(node).scale.y;
      }
    }
    slot.age += dtMs;
    const cracked = bell.crackedMs > 0;
    if (slot.node) {
      let angle = slot.swing * Math.exp(-slot.age / 750) * Math.sin(slot.age / 110);
      if (cracked) angle += 0.16;
      else if (gathering) angle += Math.sin(this.time * 31 + slot.home.x) * 0.035;
      this.tip.setFromAxisAngle(SWING_AXIS, angle);
      slot.node.quaternion.multiplyQuaternions(this.tip, slot.rest);
      slot.node.position.set(slot.home.x + Math.sin(angle) * slot.hang, slot.home.y + slot.hang * (1 - Math.cos(angle)), slot.home.z);
    }
    if (!cracked) {
      crack.hide();
      return;
    }
    const left = Math.min(1, bell.crackedMs / slot.crackTotal);
    this.look.width = 0.08;
    this.look.dashes = 7;
    this.look.gap = 0.15 + left * 0.65;
    this.look.turn = 0.03;
    this.look.fill = 0;
    crack.show(bell.pos.x, heightAt(view.level, bell.pos), bell.pos.z, 1.45, 0.72, this.look);
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.node = null;
      slot.swing = 0;
    }
    for (const r of [...this.cracks, ...this.ringers]) r.hide();
  }

  dispose(): void {
    for (const r of [...this.cracks, ...this.ringers]) r.dispose();
  }
}
