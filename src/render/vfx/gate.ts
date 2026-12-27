/** A shortcut's shutter: its doors roll up into the lintel with a little dust, and stay there. */
import { Group, Mesh, type Object3D } from 'three';
import type { SimEvent } from '../../sim/contracts/events';
import '../../sim/contracts/shortcuts';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import type { Puffs } from './puffs';
import type { Ripples } from './rings';
import { restOf, type Scenery } from './scenery';

const ROLL_MS = 900;
/** What is left showing under the lintel. */
const LEFT = 0.12;

interface Leaf {
  node: Object3D;
  y: number;
  scale: number;
  height: number;
}

interface Gate {
  id: string;
  leaves: Leaf[];
  /** 0 shut, 1 rolled up. */
  t: number;
}

export class Gates {
  readonly root = new Group();
  private gates: Gate[] = [];
  private version = -1;

  constructor(
    private readonly ripples: Ripples,
    private readonly puffs: Puffs,
  ) {}

  handle(event: SimEvent, view: WorldView): void {
    if (event.type !== 'shortcut:opened') return;
    const y = heightAt(view.level, event.pos);
    this.ripples.spawn(event.pos.x, y, event.pos.z, 0.4, 2.6, 700, 0.7, 0xdfe6dd, 0.09, 14);
    for (let i = 0; i < 9; i++) this.puffs.emit(event.pos.x + (i - 4) * 0.32, y + 0.25, event.pos.z + 0.35, 0x93a19d, 0.75, 800 + (i % 3) * 180, 0, 0.45, 0.35, 0.65);
  }

  private find(view: WorldView, scenery: Scenery): void {
    this.gates = (view.level.shortcuts ?? []).map(({ id, gate }) => {
      const leaves: Leaf[] = [];
      for (let i = 0; ; i++) {
        const node = scenery.get(`gate/${id}/${i}`);
        if (!(node instanceof Mesh)) break;
        node.geometry.computeBoundingBox();
        const rest = restOf(node);
        leaves.push({ node, y: rest.position.y, scale: rest.scale.y, height: node.geometry.boundingBox!.max.y * rest.scale.y });
      }
      // Already open when the room is entered: no show.
      return { id, leaves, t: view.level.blockers.includes(gate) ? 0 : 1 };
    });
  }

  update(view: WorldView, scenery: Scenery, dtMs: number): void {
    if (scenery.version !== this.version) {
      this.version = scenery.version;
      this.find(view, scenery);
    }
    for (const gate of this.gates) {
      const def = view.level.shortcuts?.find((s) => s.id === gate.id);
      if (!def) continue;
      const open = !view.level.blockers.includes(def.gate);
      // A retry shuts it again only if the profile never heard of it.
      gate.t = open ? Math.min(1, gate.t + dtMs / ROLL_MS) : 0;
      const eased = gate.t * gate.t * (3 - 2 * gate.t);
      const shown = 1 - eased * (1 - LEFT);
      for (const leaf of gate.leaves) {
        leaf.node.scale.y = leaf.scale * shown;
        leaf.node.position.y = leaf.y + leaf.height * (1 - shown);
      }
    }
  }

  clear(): void {
    this.gates = [];
    this.version = -1;
  }
}
