/** Steel turning a blade (v1): a pale crescent stands where the plate was, and the sparks come back. */
import { Group, Vector3 } from 'three';
import type { WorldView } from '../../sim/contracts/view';
import { Ribbon } from './ribbon';
import type { Sparks } from './sparks';

const POOL = 3;
const LIFE_MS = 340;
const PALE = 0xe8f4f2;

export class Deflects {
  readonly root = new Group();
  private readonly items = Array.from({ length: POOL }, () => {
    const arc = new Ribbon(14, PALE);
    return { arc, age: LIFE_MS, centre: new Vector3(), towards: 0, radius: 0.8 };
  });
  private next = 0;
  private readonly at = new Vector3();

  constructor(private readonly sparks: Sparks) {
    this.root.add(...this.items.map((i) => i.arc.mesh));
  }

  burst(actorId: number, view: WorldView): void {
    const actor = view.actors.find((a) => a.id === actorId);
    if (!actor) return;
    const item = this.items[this.next]!;
    this.next = (this.next + 1) % POOL;
    item.age = 0;
    item.towards = Math.atan2(view.player.pos.x - actor.pos.x, view.player.pos.z - actor.pos.z);
    item.radius = actor.radius + 0.28;
    item.centre.set(actor.pos.x, actor.height + 1.05, actor.pos.z);
    this.at.set(
      actor.pos.x + Math.sin(item.towards) * item.radius,
      actor.height + 1.05,
      actor.pos.z + Math.cos(item.towards) * item.radius,
    );
    this.sparks.burst(this.at, 9, 4.6, PALE);
  }

  clear(): void {
    for (const item of this.items) {
      item.age = LIFE_MS;
      item.arc.mesh.visible = false;
    }
  }

  update(forward: Vector3, dtMs: number): void {
    for (const item of this.items) {
      item.age += dtMs;
      const t = item.age / LIFE_MS;
      item.arc.mesh.visible = t < 1;
      if (t >= 1) continue;
      const points = item.arc.points;
      const radius = item.radius + 0.12 * t;
      points.forEach((p, i) => {
        const a = item.towards + (i / (points.length - 1) - 0.5) * 2.1;
        p.set(Math.sin(a) * radius, Math.sin((i / (points.length - 1)) * Math.PI) * 0.12, Math.cos(a) * radius).add(item.centre);
      });
      const u = item.arc.uniforms;
      u.uHead.value = 1;
      u.uTail.value = 4;
      u.uAlpha.value = 1 - t * t;
      item.arc.commit(0.26 * (1 - t * 0.5), forward, 0.9);
    }
  }

  dispose(): void {
    for (const item of this.items) item.arc.dispose();
  }
}
