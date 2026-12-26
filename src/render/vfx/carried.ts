/**
 * The lantern a watchman walks with (v1): in his off hand, lit or dead. Swallowed, the wick smokes;
 * lit again at a lamp, it flares.
 */
import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector3, type Object3D } from 'three';
import { lerp } from '../../core/math';
import type { ContentIndex } from '../../sim/contracts/content';
import type { SimEvent } from '../../sim/contracts/events';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import type { Figures } from './figures';
import type { Puffs } from './puffs';
import { glowTexture } from './textures';

const POOL = 4;
const FLARE_MS = 420;
const HELD_M = 0.72;

/** The pool of light an actor carries lies on the actor himself. */
export function carriedPool(view: WorldView, actor: ActorView): boolean {
  return view.lightPools.some((p) => p.source === 'handlamp' && Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z) < 0.15);
}

interface Slot {
  group: Group;
  glass: MeshBasicMaterial[];
  halo: Sprite;
  actorId: number;
  flare: number;
  hand: Object3D | null;
  owner: Object3D | null;
}

export class CarriedLamps {
  readonly root = new Group();
  private readonly slots: Slot[] = [];
  private readonly at = new Vector3();
  private time = 0;

  constructor(
    private readonly content: ContentIndex,
    lanternProp: Object3D,
    private readonly puffs: Puffs,
  ) {
    for (let i = 0; i < POOL; i++) {
      const group = new Group();
      const prop = lanternProp.clone(true);
      const glass: MeshBasicMaterial[] = [];
      prop.traverse((node) => {
        if (node instanceof Mesh && node.material instanceof MeshBasicMaterial) {
          node.material = node.material.clone();
          glass.push(node.material as MeshBasicMaterial);
        }
      });
      // Bigger than the thief's own: it has to read as the thing that lights the floor.
      prop.scale.setScalar(1.35);
      prop.position.y = -0.12;
      const halo = new Sprite(
        // Through the body too: whichever way he turns, the light on him is his own.
        new SpriteMaterial({ map: glowTexture(), color: 0xffa53c, transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false }),
      );
      halo.position.set(0.12, 0.02, 0.12);
      group.add(prop, halo);
      group.visible = false;
      this.slots.push({ group, glass, halo, actorId: -1, flare: 0, hand: null, owner: null });
      this.root.add(group);
    }
  }

  handle(event: SimEvent): void {
    if (event.type !== 'handlamp:out' && event.type !== 'handlamp:lit') return;
    const slot = this.slots.find((s) => s.actorId === event.actorId);
    if (!slot) return;
    if (event.type === 'handlamp:lit') slot.flare = FLARE_MS;
    else {
      const p = slot.group.position;
      for (let i = 0; i < 4; i++) this.puffs.emit(p.x + i * 0.05 - 0.08, p.y + 0.1 * i, p.z, 0x9db2b6, 0.42, 900 + i * 180, 0.06 * i - 0.09, 0.55);
    }
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.actorId = -1;
      slot.owner = slot.hand = null;
      slot.group.visible = false;
    }
  }

  update(view: WorldView, figures: Figures | null, alpha: number, dtMs: number): void {
    this.time += dtMs / 1000;
    let used = 0;
    for (const actor of view.actors) {
      const slot = this.slots[used];
      if (!slot) break;
      if (!actor.alive || !this.content.actorDef(actor.defId).handlamp) continue;
      used++;
      slot.actorId = actor.id;
      const figure = figures?.viewOf(actor.id);
      if (figure && slot.owner !== figure.model) {
        slot.owner = figure.model;
        slot.hand = figure.model.getObjectByName('handslotl') ?? null;
      }
      const lit = carriedPool(view, actor);
      const x = lerp(actor.prevPos.x, actor.pos.x, alpha);
      const z = lerp(actor.prevPos.z, actor.pos.z, alpha);
      if (slot.hand) {
        slot.hand.getWorldPosition(this.at);
        // Held out from the body and a little up: by the hip it vanishes behind his own cloak.
        const dx = this.at.x - x;
        const dz = this.at.z - z;
        const out = HELD_M / (Math.hypot(dx, dz) || 1);
        this.at.set(x + dx * out, this.at.y + 0.3, z + dz * out);
      } else this.at.set(x + Math.cos(actor.facing) * HELD_M, actor.height + 0.85, z - Math.sin(actor.facing) * HELD_M);
      slot.group.position.copy(this.at);
      slot.group.visible = true;
      slot.flare = Math.max(0, slot.flare - dtMs);
      const flicker = 1 + Math.sin(this.time * 11 + actor.id) * 0.07;
      for (const material of slot.glass) {
        if (lit) material.color.setRGB(1.6 * flicker, 1.0 * flicker, 0.38);
        else material.color.setRGB(0.09, 0.07, 0.05);
      }
      slot.halo.visible = lit;
      const flare = slot.flare / FLARE_MS;
      slot.halo.scale.setScalar((0.95 + flare * 1.6) * flicker);
      slot.halo.material.opacity = 0.45 + 0.5 * flare;
    }
    for (let i = used; i < POOL; i++) this.slots[i]!.group.visible = false;
  }

  dispose(): void {
    for (const slot of this.slots) {
      for (const material of slot.glass) material.dispose();
      slot.halo.material.dispose();
    }
  }
}
