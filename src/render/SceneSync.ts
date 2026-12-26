/** Mirrors the read-only WorldView into scene objects. */
import * as THREE from 'three';
import { lerpVec } from '../core/math';
import type { ContentIndex } from '../sim/contracts/content';
import type { BodyView, WorldView } from '../sim/contracts/view';
import { createBodyMesh, createLampMesh, createLevelMesh, disposeTree, PALETTE } from './placeholders';

export class SceneSync {
  readonly root = new THREE.Group();
  private levelId: string | null = null;
  private readonly bodies = new Map<number, THREE.Group>();
  private readonly lamps = new Map<string, THREE.MeshBasicMaterial>();

  constructor(private readonly content: ContentIndex) {}

  update(view: WorldView, alpha: number): void {
    if (view.level.id !== this.levelId) this.build(view);
    this.place(view.player, alpha, PALETTE.player);
    for (const actor of view.actors) this.place(actor, alpha, PALETTE.enemy);
    for (const lamp of view.lamps) this.lamps.get(lamp.id)?.color.setHex(lamp.lit ? PALETTE.saffron : PALETTE.copperDark);
  }

  /** Drops everything so the next update rebuilds (used on restart). */
  clear(): void {
    disposeTree(this.root);
    this.root.clear();
    this.bodies.clear();
    this.lamps.clear();
    this.levelId = null;
  }

  private build(view: WorldView): void {
    this.clear();
    this.levelId = view.level.id;
    this.root.add(createLevelMesh(view.level, this.content.balance.presentation));
    for (const lamp of view.lamps) {
      const { group, flame } = createLampMesh();
      group.position.set(lamp.pos.x, 0, lamp.pos.z);
      this.lamps.set(lamp.id, flame);
      this.root.add(group);
    }
  }

  private place(body: BodyView, alpha: number, color: number): void {
    let mesh = this.bodies.get(body.id);
    if (!mesh) {
      mesh = createBodyMesh(body.radius, color);
      this.bodies.set(body.id, mesh);
      this.root.add(mesh);
    }
    const p = lerpVec(body.prevPos, body.pos, alpha);
    mesh.position.set(p.x, body.height, p.z);
    mesh.rotation.y = body.facing;
    mesh.scale.y = body.sneaking ? 0.7 : 1;
    mesh.visible = body.alive;
  }
}
