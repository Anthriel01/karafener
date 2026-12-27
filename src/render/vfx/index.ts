/** All world feedback, pooled: nothing is created while playing. */
import { Group, Vector3, type Mesh, type Object3D, type ShaderMaterial } from 'three';
import type { ContentIndex } from '../../sim/contracts/content';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { PLAYER_ID } from '../../sim/contracts/types';
import type { GridUniforms } from '../light/lightGrid';
import { AbsorbEffects } from './absorb';
import { Arrows } from './arrows';
import { Bells } from './bells';
import { BellMasterTells } from './canci';
import { CarriedLamps } from './carried';
import { ClothEffects } from './cloth';
import { Curfew } from './curfew';
import { Deflects } from './deflect';
import type { Figures } from './figures';
import { Forge } from './forge';
import { Gates } from './gate';
import { Puffs } from './puffs';
import { Ripples } from './rings';
import { RopeLamps } from './rope';
import { Scenery } from './scenery';
import type { CharacterAssets } from '../characters/assets';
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
import { Shades } from './shades';
import { StaffRings } from './staffRing';
import { ShadowStage } from './stage';
import { Cold } from './zemheri';

/** How long the indicators take to leave when the last scene starts. */
const BARE_MS = 400;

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
  /** The built room, for its named fittings; null until it is loaded. */
  scenery: Object3D | null;
  /** Bodies and hands for the effects that hang on them. */
  figures: Figures | null;
}

export class Vfx {
  readonly root = new Group();
  private readonly ring = new FootRing();
  private readonly detection = new DetectionLine();
  private readonly marks = new AwarenessMarks();
  private readonly cones: VisionCones;
  private readonly telegraphs: Telegraphs;
  private readonly noise = new NoiseRings();
  private readonly staff = new StaffRings();
  private readonly shades = new Shades();
  private readonly absorb = new AbsorbEffects();
  private readonly sparks = new Sparks();
  private readonly arrows: Arrows;
  private readonly fire: Fire;
  private readonly beacons: Beacons;
  private readonly scenery = new Scenery();
  private readonly puffs = new Puffs();
  private readonly ropes: RopeLamps;
  private readonly carried: CarriedLamps;
  private readonly deflects = new Deflects(this.sparks);
  private readonly cloth = new ClothEffects(this.puffs);
  private readonly curfew = new Curfew();
  private readonly ripples = new Ripples();
  private readonly forge = new Forge(this.ripples, this.puffs);
  private readonly bells = new Bells(this.ripples, this.puffs);
  private readonly cold = new Cold(this.ripples, this.puffs);
  private readonly shadowStage = new ShadowStage(this.ripples, this.puffs);
  private readonly gates = new Gates(this.ripples, this.puffs);
  private readonly canci: BellMasterTells;
  /** Arm's reach of the lantern law, metres. */
  private readonly safeM: number;
  private readonly seen = new Vector3();
  private readonly at = new Vector3();
  /** The boss's last light, being drunk. */
  private readonly pyre = new Vector3();
  private finaleMs = Infinity;
  private pulls = 0;
  /** Cones, attack shapes, marks, threat and noise lines: what the last scene is played without. */
  private readonly indicators: readonly Mesh[];
  /** Since the boss knelt; null while the night is still being played. */
  private bareMs: number | null = null;
  private bareTick = 0;

  constructor(content: ContentIndex, grid: GridUniforms, arrowModel: Object3D, lanternProp: Object3D, _assets: CharacterAssets) {
    this.cones = new VisionCones(content, grid);
    this.safeM = content.balance.perception.curfew.safeM;
    this.canci = new BellMasterTells(content, this.ripples);
    this.telegraphs = new Telegraphs(content);
    this.arrows = new Arrows(content, arrowModel, lanternProp);
    this.beacons = new Beacons(content, lanternProp);
    this.ropes = new RopeLamps(lanternProp, (at, count, speed) => this.sparks.burst(at, count, speed));
    this.carried = new CarriedLamps(content, lanternProp, this.puffs);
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
      ...this.staff.meshes.map((r) => r.mesh),
      this.shades.root,
      this.puffs.root,
      this.ropes.root,
      this.carried.root,
      this.deflects.root,
      this.cloth.root,
      this.curfew.root,
      ...this.ripples.meshes,
      this.forge.root,
      this.bells.root,
      this.canci.root,
      this.shadowStage.root,
      this.cold.root,
    );
    this.indicators = [
      this.detection.ribbon.mesh,
      ...this.marks.meshes,
      ...this.cones.meshes,
      ...this.telegraphs.meshes,
      ...this.noise.meshes.map((n) => n.mesh),
      ...this.staff.meshes.map((r) => r.mesh),
    ];
  }

  setReducedFlashes(reduced: boolean): void {
    this.absorb.flashScale = reduced ? 0.35 : 1;
    this.telegraphs.flashScale = reduced ? 0.25 : 1;
  }

  handleEvents(events: readonly SimEvent[], view: WorldView, lampAnchors: ReadonlyMap<string, Object3D>): void {
    const height = view.player.height;
    for (const event of events) {
      this.noise.handle(event, height);
      this.staff.handle(event, view);
      this.telegraphs.handle(event, height);
      this.carried.handle(event);
      this.curfew.handle(event);
      this.forge.handle(event, view);
      this.bells.handle(event, view);
      this.cold.handle(event, view);
      this.canci.handle(event, view);
      this.shadowStage.handle(event, view);
      this.gates.handle(event, view);
      if (event.type === 'boss:finale' && event.stage === 'kneel') {
        this.bareMs = 0;
        this.bareTick = view.tick;
      }
      if (event.type === 'lamp:cut') this.ropes.cut(event.lampId, view, this.scenery);
      else if (event.type === 'screen:torn') this.cloth.torn(event.screenId, view, this.scenery);
      else if (event.type === 'armour:deflect') this.deflects.burst(event.actorId, view);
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

  update({ view, alpha, dtMs, feet, lantern, forward, scenery, figures }: VfxFrame): void {
    this.scenery.set(scenery);
    this.noise.listening = !!(view.level.hammers?.length || view.level.bells?.length || view.level.conduits?.length);
    this.ring.update(view, feet.x, feet.z, dtMs);
    this.detection.update(view, this.seenFrom(view) ?? feet, forward, dtMs);
    this.cones.update(view, alpha, dtMs);
    this.marks.update(view, forward);
    this.telegraphs.update(view, alpha, dtMs);
    this.beacons.update(view, alpha, dtMs);
    this.noise.update(dtMs);
    this.staff.update(dtMs);
    this.shades.update(view);
    this.absorb.update(view, lantern, forward, dtMs);
    this.sparks.update(forward, dtMs);
    this.arrows.update(view, alpha, forward, dtMs);
    this.fire.update(view, alpha, forward, dtMs);
    this.puffs.update(dtMs);
    this.ropes.update(view, this.scenery, forward, dtMs);
    this.carried.update(view, figures, alpha, dtMs);
    this.deflects.update(forward, dtMs);
    this.cloth.update(view, this.scenery, figures, alpha, dtMs);
    this.curfew.update(view, this.scenery, feet, this.safeM, dtMs);
    this.forge.update(view, this.scenery, forward, dtMs);
    this.bells.update(view, this.scenery, dtMs);
    this.cold.update(view, feet, alpha, dtMs);
    this.canci.update(view, feet, alpha, dtMs);
    this.shadowStage.update(view, forward, alpha, dtMs);
    this.gates.update(view, this.scenery, dtMs);
    this.ripples.update(dtMs);
    this.finale(dtMs);
    // The same room played again keeps this object: an earlier tick means a new night.
    if (view.tick < this.bareTick) this.bareMs = null;
    this.strip(dtMs);
  }

  /** Only the lamps, the shadow and the breath ring stay. Runs last: each indicator has just set its own alpha. */
  private strip(dtMs: number): void {
    if (this.bareMs === null) return;
    this.bareMs += dtMs;
    const keep = 1 - this.bareMs / BARE_MS;
    for (const mesh of this.indicators) {
      if (keep <= 0) mesh.visible = false;
      else if (mesh.visible) (mesh.material as ShaderMaterial).uniforms.uAlpha!.value *= keep;
    }
  }

  /** Given away by a shadow on cloth: the "why" line goes to the shadow, not to the feet. */
  private seenFrom(view: WorldView): Vector3 | null {
    const { detection } = view;
    if (detection?.cause !== 'shadow') return null;
    const watcher = view.actors.find((a) => a.id === detection.actorId);
    return watcher ? this.cloth.seenAt(view, watcher.pos, this.seen) : null;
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
    this.bareMs = null;
    this.noise.clear();
    this.staff.clear();
    this.telegraphs.clear();
    this.absorb.clear();
    this.sparks.clear();
    this.arrows.clear();
    this.puffs.clear();
    this.ropes.clear();
    this.carried.clear();
    this.deflects.clear();
    this.cloth.clear();
    this.curfew.clear();
    this.ripples.clear();
    this.forge.clear();
    this.bells.clear();
    this.cold.clear();
    this.canci.clear();
    this.shadowStage.clear();
    this.gates.clear();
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
    this.staff.dispose();
    this.shades.dispose();
    this.puffs.dispose();
    this.ropes.dispose();
    this.carried.dispose();
    this.deflects.dispose();
    this.cloth.dispose();
    this.curfew.dispose();
    this.ripples.dispose();
    this.forge.dispose();
    this.bells.dispose();
    this.cold.dispose();
    this.canci.dispose();
    this.shadowStage.dispose();
  }
}
