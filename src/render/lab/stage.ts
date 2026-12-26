/**
 * Inspection stage: every character on a gridded floor, driven by fake ActionViews through the same
 * director, procedural layers and lantern as the game.
 */
import * as THREE from 'three';
import type { CharacterAnimSet } from '../../content/animsets/data/define';
import { CHARACTER_MODELS, HERO_MODEL } from '../../content/animsets/data/models';
import { content } from '../../content';
import { DEG2RAD } from '../../core/angle';
import type { BodyView, LightFieldView } from '../../sim/contracts/view';
import { loadCharacterAssets } from '../characters/assets';
import { CharacterView } from '../characters/CharacterView';
import { Lantern } from '../characters/lantern';
import { BodyMotion } from '../characters/motion';
import { TakedownGrip, takedownTwist } from '../characters/takedownGrip';
import { Atmosphere, NIGHT } from '../light/atmosphere';
import { LightGrid } from '../light/lightGrid';
import { createPatcher } from '../light/patcher';
import { MOVES, type Move } from './moves';

export { MOVES };

interface Actor {
  id: string;
  view: CharacterView;
  motion: BodyMotion;
  home: THREE.Vector3;
  move: Move;
  elapsed: number;
  travelled: number;
  shotPlayed: boolean;
}

const PAUSE_MS = 500;
/** Where the sim seats a takedown victim, metres ahead. */
const SEAT_M = 0.8;
const BEAT_MS = 1600;

export class Stage {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly actors: Actor[] = [];
  private lantern: Lantern | null = null;
  private readonly anchor = new THREE.Vector3();
  private readonly belt = new THREE.Vector3();
  private focus = 'hero';
  private zoom = 4.2;
  facing = 45;
  private grip: TakedownGrip | null = null;
  /** The guard stands in front of the hero to be taken down. */
  /** The character being taken down, when the hero is showing that. */
  private partner: string | null = null;
  embers = 3;
  /** Camera elevation, degrees: the game looks down at 35; a low angle shows the footwork. */
  pitch = 35;

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly atmosphere = new Atmosphere(),
  ) {
    this.scene.background = NIGHT;
    this.scene.add(atmosphere.root);
  }

  async load(): Promise<void> {
    const grid = new LightGrid(content.balance.light);
    const patcher = createPatcher(grid.uniforms);
    const size = 96;
    const intensity = new Float32Array(size * size);
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - size / 2, z - size / 2) * 0.25;
        intensity[z * size + x] = Math.max(0, Math.min(1, 1.25 - d / 6));
      }
    }
    const field: LightFieldView = {
      cellSize: 0.25,
      width: size,
      height: size,
      origin: { x: -12, z: -12 },
      intensity,
      version: 1,
      bandAt: () => 2,
    };
    grid.update(field, 1000);

    const floor = new THREE.MeshStandardMaterial({ color: 0x46555a, roughness: 0.95 });
    patcher.patch(floor, 'floor');
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), floor);
    plane.receiveShadow = true;
    const lines = new THREE.GridHelper(24, 48, 0x22353b, 0x22353b);
    lines.position.y = 0.002;
    this.scene.add(plane, lines);

    const assets = await loadCharacterAssets();
    const specs = Object.keys(MOVES).map((id, i) => {
      const model = id === 'hero' ? HERO_MODEL : CHARACTER_MODELS[id]!;
      return { id, model, set: content.animsets.get(model.animset) as CharacterAnimSet, x: (i % 6) * 1.6 - 4 + (i >= 6 ? 0.8 : 0) };
    });
    for (const { id, model, set, x } of specs) {
      const view = new CharacterView(
        model,
        { template: assets.models.get(model.file)!, clips: assets.clips, set, patcher },
        false,
      );
      // Laid out along the camera's right axis.
      const home = new THREE.Vector3(x * 0.707, 0, -x * 0.707);
      if (id === 'hero') this.grip = new TakedownGrip(view);
      this.scene.add(view.root);
      if (view.swipe) this.scene.add(view.swipe.mesh);
      if (id !== 'hero') for (const prop of ['bow', 'arrow']) view.showProp(prop, false);
      this.actors.push({ id, view, motion: new BodyMotion(), home, move: {}, elapsed: 0, travelled: 0, shotPlayed: false });
    }
    this.lantern = new Lantern(assets.lantern, patcher);
    this.scene.add(this.lantern.root);
    this.show('hero');
  }

  /** Focus one character ('all' shows the line-up) and give it a move. */
  show(id: string, move?: string, zoom?: number): void {
    this.focus = id;
    this.zoom = zoom ?? (id === 'all' ? 8 : ['kandilci', 'canci', 'hayali', 'karakoncolos'].includes(id) ? 4.6 : 3.2);
    this.partner = id === 'hero' && move?.startsWith('takedown') ? (move.split('-')[1] ?? 'guard') : null;
    for (const actor of this.actors) {
      const partner = actor.id === this.partner;
      actor.view.root.visible = id === 'all' || actor.id === id || partner;
      const name = partner ? 'takedown-victim' : (move ?? 'idle');
      actor.move = (actor.view.root.visible ? MOVES[actor.id]![name] : undefined) ?? {};
      actor.elapsed = 0;
      actor.travelled = 0;
      actor.shotPlayed = false;
      actor.view.staff?.setPeriod(BEAT_MS, 0);
      actor.view.swipe?.clear();
      if (actor.view.swipe && !actor.view.root.visible) actor.view.swipe.mesh.visible = false;
    }
    if (this.lantern) this.lantern.root.visible = id === 'all' || id === 'hero';
    const hero = this.actors[0];
    if (hero) hero.motion.facing = this.facing * DEG2RAD;
  }

  resize(width: number, height: number): void {
    this.aspect = width / height;
  }

  private aspect = 16 / 9;

  step(dtMs: number): void {
    for (const actor of this.actors) this.drive(actor, dtMs);
    const victim = this.actors.find((a) => a.id === this.partner);
    const hero = this.actors[0];
    if (victim && hero) {
      this.grip?.begin(victim.view);
      this.grip?.apply(hero.motion.input.action);
    }
    const solo = this.actors.find((a) => a.id === this.focus);
    const look = solo ? solo.view.root.position : new THREE.Vector3();
    const halfH = this.zoom / 2;
    Object.assign(this.camera, { left: -halfH * this.aspect, right: halfH * this.aspect, top: halfH, bottom: -halfH });
    this.camera.updateProjectionMatrix();
    const yaw = 45 * DEG2RAD;
    const pitch = this.pitch * DEG2RAD;
    const target = new THREE.Vector3(look.x, this.pitch < 20 ? 0.45 : 0.85, look.z);
    this.camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(30)
      .add(target);
    this.camera.lookAt(target);
    this.atmosphere.update({ lamps: [] } as never, target, dtMs);
    this.gl.render(this.scene, this.camera);
  }

  private drive(actor: Actor, dtMs: number): void {
    const move = actor.move;
    actor.elapsed += dtMs;
    const facing = this.facing * DEG2RAD;
    const heading = facing + (move.angle ?? 0) * DEG2RAD;
    const speed = move.speed ?? 0;
    const action = move.action;
    let active: BodyView['action'] = null;
    if (action) {
      const total = action.windup + action.active + action.recover;
      const t = actor.elapsed % (total + PAUSE_MS);
      // A victim dies once; everything else repeats.
      if (t < total && !(move.dead && actor.elapsed > total)) active = { id: action.id, phase: 'windup', elapsedMs: t, durations: action };
    }
    const moving = !action || action.id !== 'dash' || active !== null;
    actor.motion.input.guard = move.guard ?? false;
    if (move.shot && !actor.shotPlayed) {
      actor.view.director.play(move.shot);
      actor.shotPlayed = true;
    }
    if (move.shot && actor.elapsed > 2200) {
      actor.elapsed = 0;
      actor.shotPlayed = false;
    }

    // Travel along the heading and wrap, so foot sliding shows against the grid.
    actor.travelled += (moving ? speed : 0) * (dtMs / 1000);
    const along = speed > 0 ? ((actor.travelled + 4) % 8) - 4 : 0;
    const position = actor.view.root.position;
    position.set(actor.home.x + Math.sin(heading) * along, 0, actor.home.z + Math.cos(heading) * along);
    if (this.focus !== 'all') position.sub(actor.home);
    const felled = actor.id === this.partner;
    if (felled) position.set(Math.sin(facing) * SEAT_M, 0, Math.cos(facing) * SEAT_M);
    const grip = actor.id === 'hero' ? this.grip : null;
    grip?.place(active, facing, actor.view.root);

    const body: BodyView = {
      id: 1,
      pos: { x: position.x, z: position.z },
      prevPos: { x: position.x, z: position.z },
      height: 0,
      facing,
      velocity: moving ? { x: Math.sin(heading) * speed, z: Math.cos(heading) * speed } : { x: 0, z: 0 },
      radius: 0.35,
      hp: 1,
      maxHp: 1,
      alive: !move.dead || (!move.action && actor.elapsed < 400),
      action: active,
      sneaking: move.sneaking ?? false,
      hitstopMs: 0,
      band: 2,
    };
    const draw = move.draw ? Math.min(1, (actor.elapsed % 2600) / 1000) : 0;
    actor.motion.input.drawFraction = actor.elapsed % 2600 < 1800 ? draw : 0;
    if (move.draw && actor.elapsed % 2600 >= 1800 && actor.elapsed % 2600 - dtMs < 1800) actor.view.director.play('release');

    const view = actor.view;
    view.additive.reach += ((action?.id === 'absorb' && active ? 1 : 0) - view.additive.reach) * Math.min(1, dtMs / 90);
    view.additive.reachTarget.set(position.x + Math.sin(facing) * 3, 2.1, position.z + Math.cos(facing) * 3);
    const staff = view.staff;
    if (staff) {
      const busy = active ? (active.id === 'relight' ? 'light' : active.id === 'block' ? 'guard' : 'free') : null;
      const stance = !body.alive ? 'free' : (move.stance ?? busy ?? (move.guard ? 'guard' : 'beat'));
      if (stance === 'beat' && Math.floor(actor.elapsed / BEAT_MS) !== Math.floor((actor.elapsed - dtMs) / BEAT_MS)) staff.strike();
      staff.update(stance, view.stride.moving, view.stride.phase, dtMs);
    }
    actor.motion.step(view, body, action?.shape ?? null, 1, dtMs, 60, null);
    view.root.rotation.y = actor.motion.facing + (felled ? takedownTwist(actor.elapsed) : 0) + (grip?.turn(active) ?? 0);
    view.trail(actor.motion.input.action, actor.motion.input.attackShape, dtMs);
    actor.motion.coilScale = actor.id === 'hero' ? 0.4 : actor.id === 'kandilci' ? 0.9 : 1;
    if (actor.id === 'golge' || actor.id === 'calinmis-golge') view.materials.flash.value = actor.motion.flash;

    if (actor.id === 'hero') this.dressHero(actor, dtMs);
  }

  private dressHero(actor: Actor, dtMs: number): void {
    const view = actor.view;
    const state = view.director.stateKey;
    const drawing = state === 'draw' || state === 'aim' || state.startsWith('shot:release');
    view.showProp('bow', drawing);
    view.showProp('arrow', state === 'draw' || state === 'aim');
    view.showProp('dagger', !drawing);
    view.root.updateWorldMatrix(true, true);
    view.nockArrow();
    view.bone('handslotl').getWorldPosition(this.anchor);
    if (drawing) {
      view.bone('hips').getWorldPosition(this.belt);
      this.belt.x -= Math.cos(actor.motion.facing) * 0.24;
      this.belt.z += Math.sin(actor.motion.facing) * 0.24;
      this.belt.y += 0.12;
      this.anchor.copy(this.belt);
    }
    this.lantern?.update(this.anchor, actor.motion.facing, this.embers, this.embers >= 3, dtMs);
  }

  /** World positions of named bones or props of a character, for measurements by the tools. */
  points(id: string, names: readonly string[]): THREE.Vector3[] {
    const view = this.actors.find((a) => a.id === id)!.view;
    view.root.updateWorldMatrix(true, true);
    return names.map((n) => view.model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()));
  }
}
