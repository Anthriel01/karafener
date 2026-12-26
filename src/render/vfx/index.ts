/** All world feedback, pooled: nothing is created while playing. */
import { Group, Vector3, type Object3D } from 'three';
import type { ContentIndex } from '../../sim/contracts/content';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { PLAYER_ID } from '../../sim/contracts/types';
import type { GridUniforms } from '../light/lightGrid';
import { AbsorbEffects } from './absorb';
import { Arrows } from './arrows';
import { Beacons } from './beacons';
import { ABSORB_SETTLE_MS, FINALE } from '../../content/animsets/data/timing';
import { VisionCones } from './cones';
import { DetectionLine } from './detection';
import { Fire } from './fire';
import { FootRing } from './footRing';
import { AwarenessMarks } from './marks';
import { NoiseRings } from './noise';
import { Sparks } from './sparks';
import { Telegraphs } from './telegraphs';

export interface VfxFrame {
  view: WorldView;
  alpha: number;
  dtMs: number;
  /** Interpolated hero feet. */
  feet: Vector3;
  /** Hero lantern flame. */
  lantern: Vector3;
  /** Camera view direction. */
  forward: Vector3;
}

export class Vfx {
  readonly root = new Group();
  private readonly ring = new FootRing();
  private readonly detection = new DetectionLine();
  private readonly marks = new AwarenessMarks();
  private readonly cones: VisionCones;
  private readonly telegraphs: Telegraphs;
  private readonly noise = new NoiseRings();
  private readonly absorb = new AbsorbEffects();
  private readonly sparks = new Sparks();
  private readonly arrows: Arrows;
  private readonly fire: Fire;
  private readonly beacons: Beacons;
  private readonly at = new Vector3();
  /** The boss's last light, being drunk. */
  private readonly pyre = new Vector3();
  private finaleMs = Infinity;
  private pulls = 0;

  constructor(content: ContentIndex, grid: GridUniforms, arrowModel: Object3D, lanternProp: Object3D) {
    this.cones = new VisionCones(content, grid);
    this.telegraphs = new Telegraphs(content);
    this.arrows = new Arrows(content, arrowModel, lanternProp);
    this.beacons = new Beacons(lanternProp);
    this.fire = new Fire(content);
    this.root.add(
      this.ring.mesh,
      this.detection.ribbon.mesh,
      ...this.marks.meshes,
      ...this.cones.meshes,
      ...this.telegraphs.meshes,
      ...this.noise.meshes.map((n) => n.mesh),
      this.absorb.root,
      this.sparks.root,
      this.arrows.root,
      this.fire.root,
      this.beacons.root,
    );
  }

  setReducedFlashes(reduced: boolean): void {
    this.absorb.flashScale = reduced ? 0.35 : 1;
    this.telegraphs.flashScale = reduced ? 0.25 : 1;
  }

  handleEvents(events: readonly SimEvent[], view: WorldView, lampAnchors: ReadonlyMap<string, Object3D>): void {
    const height = view.player.height;
    for (const event of events) {
      this.noise.handle(event, height);
      this.telegraphs.handle(event, height);
      if (event.type === 'hit') {
        this.sparks.burst(this.at.set(event.pos.x, height + 0.95, event.pos.z), event.heavy ? 8 : 5, event.heavy ? 4 : 3);
      } else if (event.type === 'blocked') {
        this.sparks.burst(this.at.set(event.pos.x, height + 1.05, event.pos.z), 9, 4.5);
      } else if (event.type === 'arrow:landed') {
        const smash = event.defId === 'kandilci-lantern';
        this.sparks.burst(this.at.set(event.pos.x, height + 0.3, event.pos.z), smash ? 20 : 6, smash ? 4.5 : 2.5);
      } else if (event.type === 'hazard:ignited') {
        this.sparks.burst(this.at.set(event.pos.x, height + 0.25, event.pos.z), 18, 4);
      } else if (event.type === 'armor:broken') {
        const actor = view.actors.find((a) => a.id === event.actorId);
        if (actor) this.sparks.burst(this.at.set(actor.pos.x, actor.height + 1.4, actor.pos.z), 20, 5);
      } else if (event.type === 'death' && view.actors.some((a) => a.id === event.actorId && a.isBoss)) {
        this.pyre.set(event.pos.x, height + 0.9, event.pos.z);
        this.finaleMs = 0;
        this.pulls = 0;
      } else if (event.type === 'suspicion:near-miss') {
        this.ring.tremble();
      } else if (event.type === 'ability:absorbed' && event.kind === 'lamp') {
        this.ring.settle(ABSORB_SETTLE_MS);
      } else if (event.type === 'lamp:absorbed' && event.byId === PLAYER_ID) {
        const anchor = lampAnchors.get(event.lampId);
        if (anchor) anchor.getWorldPosition(this.at);
        else this.at.set(event.pos.x, height + 2.1, event.pos.z);
        this.absorb.drink(this.at);
      } else if (event.type === 'ability:absorbed' && event.kind !== 'lamp') {
        const lift = event.kind === 'actor' ? 1.3 : event.kind === 'echo' ? 0.7 : 0.2;
        this.absorb.drink(this.at.set(event.pos.x, height + lift, event.pos.z));
      }
    }
  }

  update({ view, alpha, dtMs, feet, lantern, forward }: VfxFrame): void {
    this.ring.update(view, feet.x, feet.z, dtMs);
    this.detection.update(view, feet, forward, dtMs);
    this.cones.update(view, alpha, dtMs);
    this.marks.update(view, forward);
    this.telegraphs.update(view, alpha, dtMs);
    this.beacons.update(view, alpha, dtMs);
    this.noise.update(dtMs);
    this.absorb.update(view, lantern, forward, dtMs);
    this.sparks.update(forward, dtMs);
    this.arrows.update(view, alpha, forward, dtMs);
    this.fire.update(view, alpha, forward, dtMs);
    this.finale(dtMs);
  }

  /** Stillness, then three pulls of flame out of the body. */
  private finale(dtMs: number): void {
    const end = FINALE.still + FINALE.pullSpan;
    if (this.finaleMs >= end) return;
    this.finaleMs += dtMs;
    if (this.pulls < FINALE.pulls && this.finaleMs >= FINALE.still + (FINALE.pullSpan / FINALE.pulls) * this.pulls) {
      this.pulls++;
      this.absorb.drink(this.pyre);
    }
    this.fire.dying(this.pyre, 0.5, 1 - Math.max(0, this.finaleMs - FINALE.still) / FINALE.pullSpan);
  }

  clear(): void {
    this.finaleMs = Infinity;
    this.noise.clear();
    this.telegraphs.clear();
    this.absorb.clear();
    this.sparks.clear();
    this.arrows.clear();
  }

  dispose(): void {
    this.detection.dispose();
    this.marks.dispose();
    this.cones.dispose();
    this.absorb.dispose();
    this.sparks.dispose();
    this.arrows.dispose();
    this.fire.dispose();
    this.beacons.dispose();
  }
}
