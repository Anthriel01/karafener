/** The named fittings of the built room (`rope/<id>`, `screen/<id>`, `bell/<id>`, ...), looked up once. */
import type { Object3D } from 'three';

export class Scenery {
  private root: Object3D | null = null;
  private readonly nodes = new Map<string, Object3D>();
  /** Bumped when another room was built: cached nodes are stale. */
  version = 0;

  set(root: Object3D | null): void {
    // A room being torn down has no children; wait for the one that replaces it.
    if (root === this.root) return;
    this.root = root;
    this.nodes.clear();
    root?.traverse((node) => {
      if (node.name) this.nodes.set(node.name, node);
    });
    this.version++;
  }

  get(name: string): Object3D | undefined {
    return this.nodes.get(name);
  }

  /** Every node whose name starts with `prefix`. */
  all(prefix: string, out: Object3D[]): Object3D[] {
    out.length = 0;
    for (const [name, node] of this.nodes) if (name.startsWith(prefix)) out.push(node);
    return out;
  }
}
