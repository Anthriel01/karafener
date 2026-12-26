/**
 * Lamp drinking. While Q is held: the dashed border of the floor that will go dark and who will
 * come. On release: ribbons of light pulled from the lamp into the lantern.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { AbsorbPreview, LightFieldView, WorldView } from '../../sim/contracts/view';
import { DECAL_Y } from './ground';
import { Ribbon } from './ribbon';
import { ABSORB_BEATS } from '../../content/animsets/data/timing';
import { glowTexture } from './textures';

const MAX_EDGES = 1600;
const RIBBONS = 5;
const INHALE_MS = ABSORB_BEATS.inhale;
/** The ribbon heads arrive after `flow`; the tails take as long again to follow. */
const DRINK_MS = ABSORB_BEATS.flow * 2;
const MARKERS = 3;

export class AbsorbEffects {
  /** 1, or less when the player asked for fewer flashes. */
  flashScale = 1;
  readonly root = new Group();
  private readonly border: Mesh;
  private readonly borderPositions = new Float32Array(MAX_EDGES * 4 * 3);
  private readonly borderMaterial = new MeshBasicMaterial({ color: 0x8fc4d4, transparent: true, depthWrite: false, side: 2 });
  private readonly ribbons = Array.from({ length: RIBBONS }, (_, i) => new Ribbon(28, i % 2 ? 0xffc15a : 0xe89234));
  private readonly paths = Array.from({ length: MARKERS }, () => new Ribbon(16, 0x8fc4d4, false));
  private readonly markers: Sprite[] = [];
  private readonly lampFlash: Sprite;
  private cells = new Uint8Array(0);
  private builtFor = '';
  private age = DRINK_MS;
  private time = 0;
  private readonly source = new Vector3();
  private readonly control = new Vector3();
  private readonly flank = new Vector3();

  constructor() {
    const index = new Uint16Array(MAX_EDGES * 6);
    for (let i = 0; i < MAX_EDGES; i++) {
      const v = i * 4;
      index.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.borderPositions, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.border = new Mesh(geometry, this.borderMaterial);
    this.border.frustumCulled = false;
    this.border.renderOrder = 3;
    this.root.add(this.border);
    for (let i = 0; i < MARKERS; i++) {
      const marker = new Sprite(
        new SpriteMaterial({ map: glowTexture(), color: 0x9fdcef, depthTest: false, transparent: true, blending: AdditiveBlending }),
      );
      marker.renderOrder = 18;
      this.markers.push(marker);
      this.paths[i]!.uniforms.uDash.value = 12;
      this.root.add(marker, this.paths[i]!.mesh);
    }
    this.lampFlash = new Sprite(
      new SpriteMaterial({ map: glowTexture(), color: 0xffb04a, transparent: true, blending: AdditiveBlending, depthWrite: false }),
    );
    this.root.add(this.lampFlash, ...this.ribbons.map((r) => r.mesh));
    this.clear();
  }

  /** Starts the ribbons from the lamp's flame. */
  drink(from: Vector3): void {
    this.source.copy(from);
    this.age = -INHALE_MS;
  }

  clear(): void {
    this.age = DRINK_MS;
    this.builtFor = '';
    this.border.visible = false;
    this.lampFlash.visible = false;
    for (const item of [...this.markers, ...this.paths.map((p) => p.mesh), ...this.ribbons.map((r) => r.mesh)]) item.visible = false;
  }

  update(view: WorldView, lantern: Vector3, forward: Vector3, dtMs: number): void {
    this.time += dtMs / 1000;
    this.preview(view, view.absorbPreview, forward);
    this.flow(lantern, forward, dtMs);
  }

  private preview(view: WorldView, preview: AbsorbPreview | null, forward: Vector3): void {
    const active = preview !== null;
    this.border.visible = active;
    if (!active) this.builtFor = '';
    for (let i = 0; i < MARKERS; i++) {
      const actorId = preview?.responders[i];
      const actor = actorId === undefined ? undefined : view.actors.find((a) => a.id === actorId);
      const marker = this.markers[i]!;
      const path = this.paths[i]!;
      marker.visible = path.mesh.visible = actor !== undefined;
      if (!actor || !preview) continue;
      const bob = Math.sin(this.time * 6 + i) * 0.07;
      marker.position.set(actor.pos.x, actor.height + 2.25 + bob, actor.pos.z);
      marker.scale.set(0.55, 0.75 + 0.12 * preview.alarmStep, 1);
      path.points.forEach((p, k) => {
        const t = k / (path.points.length - 1);
        p.set(actor.pos.x + (preview.lampPos.x - actor.pos.x) * t, 0.12, actor.pos.z + (preview.lampPos.z - actor.pos.z) * t);
      });
      path.uniforms.uHead.value = 1;
      path.uniforms.uAlpha.value = 0.45;
      path.commit(0.09, forward, 0);
    }
    if (!preview) return;
    const usable = preview.inRange && preview.hasLineOfSight;
    this.borderMaterial.color.setHex(usable ? 0x9fdcef : 0x6b6f70);
    this.borderMaterial.opacity = usable ? 0.65 + 0.25 * Math.sin(this.time * 5) : 0.35;
    const key = `${preview.lampId}:${view.light.version}:${preview.cells.length}`;
    if (key !== this.builtFor) {
      this.builtFor = key;
      this.outline(view.light, preview.cells, view.player.height);
    }
  }

  /** Thin quads along every cell edge that borders the footprint; every other one is skipped (dashes). */
  private outline(field: LightFieldView, cells: readonly number[], height: number): void {
    const { width, cellSize, origin } = field;
    if (this.cells.length !== field.width * field.height) this.cells = new Uint8Array(field.width * field.height);
    this.cells.fill(0);
    for (const cell of cells) this.cells[cell] = 1;
    const y = height + DECAL_Y + 0.01;
    const half = 0.026;
    let edges = 0;
    const push = (x0: number, z0: number, x1: number, z1: number): void => {
      if (edges >= MAX_EDGES) return;
      const nx = z0 === z1 ? 0 : half;
      const nz = z0 === z1 ? half : 0;
      this.borderPositions.set(
        [x0 - nx, y, z0 - nz, x0 + nx, y, z0 + nz, x1 - nx, y, z1 - nz, x1 + nx, y, z1 + nz],
        edges * 12,
      );
      edges++;
    };
    for (const cell of cells) {
      const cx = cell % width;
      const cz = Math.floor(cell / width);
      const x = origin.x + cx * cellSize;
      const z = origin.z + cz * cellSize;
      if ((cx + cz) % 3 === 0) continue;
      if (cx === 0 || !this.cells[cell - 1]) push(x, z, x, z + cellSize);
      if (cx === width - 1 || !this.cells[cell + 1]) push(x + cellSize, z, x + cellSize, z + cellSize);
      if (!this.cells[cell - width]) push(x, z, x + cellSize, z);
      if (!this.cells[cell + width]) push(x, z + cellSize, x + cellSize, z + cellSize);
    }
    this.border.geometry.setDrawRange(0, edges * 6);
    this.border.geometry.attributes.position!.needsUpdate = true;
  }

  private flow(lantern: Vector3, forward: Vector3, dtMs: number): void {
    this.age = Math.min(DRINK_MS, this.age + dtMs);
    const t = Math.max(0, this.age / DRINK_MS);
    const running = this.age < DRINK_MS;
    this.lampFlash.visible = running;
    for (const ribbon of this.ribbons) ribbon.mesh.visible = running && this.age > 0;
    if (!running) return;
    // Inhale: the flame's halo is drawn in on itself before it is pulled away.
    const inhale = Math.min(1, 1 + this.age / INHALE_MS);
    this.lampFlash.position.copy(this.source);
    this.lampFlash.scale.setScalar(this.age < 0 ? 2.2 - 1.7 * inhale * inhale : 0.5 * (1 - t) + 0.05);
    this.lampFlash.material.opacity = this.flashScale * (this.age < 0 ? 0.3 + 0.7 * inhale : 1 - t);
    if (this.age <= 0) return;
    this.flank.subVectors(lantern, this.source).cross(forward).normalize();
    this.ribbons.forEach((ribbon, i) => {
      const spread = (i - (RIBBONS - 1) / 2) * 0.55;
      this.control.lerpVectors(this.source, lantern, 0.45).addScaledVector(this.flank, spread);
      this.control.y += 0.9 - Math.abs(spread) * 0.4;
      ribbon.points.forEach((p, k) => {
        const s = k / (ribbon.points.length - 1);
        const u = 1 - s;
        p.copy(this.source).multiplyScalar(u * u);
        p.addScaledVector(this.control, 2 * u * s).addScaledVector(lantern, s * s);
        // Smoke-like curl that tightens as it reaches the glass.
        const wave = Math.sin(s * 11 - this.time * 13 + i * 2.1) * 0.14 * u * s * 4;
        p.addScaledVector(this.flank, wave);
        p.y += Math.cos(s * 9 - this.time * 11 + i) * 0.07 * u;
      });
      ribbon.uniforms.uHead.value = t * 2.05 - i * 0.04;
      ribbon.uniforms.uTail.value = 0.85;
      ribbon.uniforms.uAlpha.value = 0.95;
      ribbon.commit(0.13 - i * 0.008, forward, 0.75);
    });
  }

  dispose(): void {
    this.border.geometry.dispose();
    this.borderMaterial.dispose();
    for (const ribbon of [...this.ribbons, ...this.paths]) ribbon.dispose();
    for (const sprite of [...this.markers, this.lampFlash]) sprite.material.dispose();
  }
}
