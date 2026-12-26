/** Every character in the world: hero, enemies, lantern, silhouettes, and their reactions to events. */
import { Group, Vector3 } from 'three';
import guardSet from '../../content/animsets/guard';
import type { CharacterAnimSet } from '../../content/animsets/data/define';
import { actorModel, CHARACTER_MODELS, HERO_MODEL, type CharacterModel } from '../../content/animsets/data/models';
import { FINALE } from '../../content/animsets/data/timing';
import { lerp } from '../../core/math';
import type { AttackShape, ContentIndex } from '../../sim/contracts/content';
import type { SimEvent } from '../../sim/contracts/events';
import { PLAYER_ID } from '../../sim/contracts/types';
import type { ActorView, BodyView, WorldView } from '../../sim/contracts/view';
import type { LightMaterialPatcher } from '../contracts';
import type { CharacterAssets } from './assets';
import { CharacterView } from './CharacterView';
import type { StaffStance } from '../anim/staffHold';
import { Silhouettes } from './silhouettes';
import { TakedownGrip, takedownTwist } from './takedownGrip';
import { Phantoms } from './phantoms';
import { Lantern } from './lantern';
import { createDresser } from './looks';
import { approach, BodyMotion } from './motion';

interface Pair {
  view: CharacterView;
  motion: BodyMotion;
}

interface Enemy extends Pair {
  /** The sim seats a takedown victim in one tick; this offset eases the body into place. */
  slide: { x: number; z: number; t: number };
  /** Time since a takedown, or -1. */
  felledMs: number;
  /** Darkening of a body nobody will ever find. */
  dissolve: number;
  /** A boss holds perfectly still for a moment before it goes down. */
  stillMs: number;
  /** A shade without light folds into the floor. */
  solid: number;
}

const SLIDE_MS = 110;
const HERO_COIL = 0.4;
const BOSS_COIL = 0.9;

/** Where the lantern arm points while a light is being taken, metres above the floor. */
const ABSORB_HEIGHT = { lamp: 2, pool: 0.2, echo: 0.6, actor: 1.2 } as const;
const anchor = new Vector3();
const belt = new Vector3();

/** What the staff is doing, from what its bearer is doing. */
function staffStance(actor: ActorView, guarding: boolean): StaffStance {
  if (!actor.alive) return 'free';
  const action = actor.action?.id;
  if (action === 'relight') return 'light';
  if (action === 'block') return 'guard';
  if (action) return 'free';
  if (actor.awareness === 'suspicious' || actor.awareness === 'startled') return 'still';
  if (guarding || actor.awareness === 'alerted') return 'guard';
  if (actor.awareness === 'searching') return 'ready';
  return 'beat';
}

export class CharacterLayer {
  /** 1, or less when the player asked for fewer flashes. */
  flashScale = 1;
  readonly root = new Group();
  private hero!: Pair;
  private readonly lantern: Lantern;
  private readonly takedown: TakedownGrip;
  private readonly enemies = new Map<number, Enemy>();
  private readonly shades: Silhouettes;
  private readonly phantoms: Phantoms;
  private readonly dresser: ReturnType<typeof createDresser>;
  private drinkMs = 0;
  private reach = 0;
  private bow = 0;
  private time = 0;
  /** Lamp being drunk, in world space. */
  private readonly drinkTarget = new Vector3();

  constructor(
    private readonly content: ContentIndex,
    private readonly assets: CharacterAssets,
    private readonly patcher: LightMaterialPatcher,
    private readonly sets: ReadonlyMap<string, CharacterAnimSet>,
  ) {
    this.hero = this.createPair(HERO_MODEL, true);
    this.hero.motion.coilScale = HERO_COIL;
    this.takedown = new TakedownGrip(this.hero.view);
    this.lantern = new Lantern(assets.lantern, patcher);
    this.shades = new Silhouettes(assets);
    this.phantoms = new Phantoms(this.root, (key) => this.createPair(CHARACTER_MODELS[key]!, false).view);
    this.dresser = createDresser(this.hero.view, this.lantern.root, this.shades.trail, patcher);
    this.root.add(this.hero.view.root, this.lantern.root, this.shades.root);
    if (this.hero.view.swipe) this.root.add(this.hero.view.swipe.mesh);
  }

  get heroView(): CharacterView {
    return this.hero.view;
  }

  heroState(): string {
    return this.hero.view.director.stateKey;
  }

  flamePosition(out: Vector3): Vector3 {
    return this.lantern.flame(out);
  }

  viewOf(id: number): CharacterView | undefined {
    return id === PLAYER_ID ? this.hero.view : this.enemies.get(id)?.view;
  }

  update(view: WorldView, alpha: number, frameMs: number): void {
    this.time += frameMs / 1000;
    this.updateHero(view, alpha, frameMs);
    for (const actor of view.actors) this.updateEnemy(actor, view, alpha, frameMs);
    for (const [id, enemy] of this.enemies) {
      if (view.actors.some((a) => a.id === id)) continue;
      enemy.view.dispose();
      this.enemies.delete(id);
    }
    // The takedown is solved against the victim's bones, so it comes after every body has moved.
    this.finishHero(view, frameMs);
    this.phantoms.update(view, alpha, frameMs);
    this.shades.update(view, this.hero.view, frameMs);
  }

  handleEvents(events: readonly SimEvent[], view: WorldView): void {
    for (const event of events) {
      switch (event.type) {
        case 'hit': {
          const pair = this.pair(event.targetId);
          if (!pair) break;
          pair.motion.flash = (event.heavy ? 1 : 0.75) * this.flashScale;
          pair.motion.flinch = event.heavy ? 1 : 0.7;
          pair.view.director.play('hurt');
          break;
        }
        case 'blocked': {
          // The guard's `block` action carries the clip.
          const pair = this.pair(event.targetId);
          if (pair) pair.motion.flash = 0.35 * this.flashScale;
          pair?.view.staff?.catch();
          break;
        }
        case 'death': {
          const enemy = this.enemies.get(event.actorId);
          if (enemy && view.actors.some((a) => a.id === event.actorId && a.isBoss)) enemy.stillMs = FINALE.still;
          break;
        }
        case 'takedown':
          this.seat(event.targetId, view);
          break;
        case 'arrow:fired':
          if (event.ownerId === PLAYER_ID) this.hero.view.director.play('release');
          break;
        case 'staff:strike':
          this.pair(event.actorId)?.view.staff?.strike();
          break;
        case 'alarm:shout':
          this.pair(event.actorId)?.view.director.play('shout');
          break;
        case 'awareness:changed': {
          const pair = this.pair(event.actorId);
          if (pair && event.to === 'startled') pair.motion.flinch = 1;
          break;
        }
        case 'dash':
          if (event.actorId === PLAYER_ID) this.shades.smear();
          break;
        case 'ability:absorbed':
          this.drinkMs = 550;
          this.drinkTarget.set(event.pos.x, view.player.height + ABSORB_HEIGHT[event.kind], event.pos.z);
          break;
        case 'boss:phase':
          if (event.phase >= 2) this.pair(event.actorId)?.view.director.play('ignite');
          break;
        case 'zemheri:struck':
          this.phantoms.swipe();
          break;
        case 'armor:broken': {
          const pair = this.pair(event.actorId);
          if (pair) {
            pair.motion.flash = this.flashScale;
            pair.motion.flinch = 1;
          }
          break;
        }
        default:
      }
    }
  }

  dispose(): void {
    this.hero.view.dispose();
    for (const enemy of this.enemies.values()) enemy.view.dispose();
    this.enemies.clear();
    this.phantoms.dispose();
    this.lantern.dispose();
    this.dresser.dispose();
    this.root.removeFromParent();
  }

  private createPair(model: CharacterModel, outlined: boolean): Pair {
    const set = this.sets.get(model.animset) ?? guardSet;
    const template = this.assets.models.get(model.file)!;
    const view = new CharacterView(model, { template, clips: this.assets.clips, set, patcher: this.patcher }, outlined);
    return { view, motion: new BodyMotion() };
  }

  private pair(id: number): Pair | undefined {
    return id === PLAYER_ID ? this.hero : this.enemies.get(id);
  }

  private shapeOf(body: BodyView): AttackShape['kind'] | null {
    const id = body.action?.id;
    return id && this.content.attacks.has(id) ? this.content.attacks.get(id).shape.kind : null;
  }

  private updateHero(view: WorldView, alpha: number, frameMs: number): void {
    const player = view.player;
    const { view: hero, motion } = this.hero;
    hero.root.position.set(lerp(player.prevPos.x, player.pos.x, alpha), player.height, lerp(player.prevPos.z, player.pos.z, alpha));
    this.takedown.place(player.action, player.facing, hero.root);
    this.hero.motion.input.drawFraction = player.drawFraction;

    const preview = view.absorbPreview;
    const drinking = this.drinkMs > 0 || (preview !== null && preview.inRange) || player.action?.id === 'absorb';
    this.drinkMs = Math.max(0, this.drinkMs - frameMs);
    if (preview && this.drinkMs <= 0) this.drinkTarget.set(preview.lampPos.x, 2, preview.lampPos.z);
    this.reach = approach(this.reach, drinking && player.alive ? 1 : 0, frameMs, 90);
    hero.additive.reach = this.reach;
    hero.additive.reachTarget.copy(this.drinkTarget);

    // The head leads: it looks where the aim already is while the body is still turning.
    motion.step(hero, player, this.shapeOf(player), alpha, frameMs, player.action ? 25 : 55, player.facing);
    hero.root.rotation.y = motion.facing + this.takedown.turn(player.action);
  }

  /** The hero's blade, bow and lantern: read off the pose as it ends up on screen. */
  private finishHero(view: WorldView, frameMs: number): void {
    const player = view.player;
    const { view: hero, motion } = this.hero;
    this.takedown.apply(motion.input.action);
    hero.trail(motion.input.action, motion.input.attackShape, player.hitstopMs > 0 ? 0 : frameMs);

    const state = hero.director.stateKey;
    const drawing = state === 'draw' || state === 'aim' || state.startsWith('shot:release');
    hero.showProp('bow', drawing);
    hero.showProp('arrow', state === 'draw' || state === 'aim');
    hero.showProp('dagger', !drawing);

    // The lantern hangs at the belt while that hand is drawing the bow or holding a shoulder.
    this.bow = approach(this.bow, drawing || player.action?.id === 'takedown' ? 1 : 0, frameMs, 60);
    hero.root.updateWorldMatrix(true, true);
    hero.nockArrow();
    hero.bone('handslotl').getWorldPosition(anchor);
    if (this.bow > 0.01) {
      hero.bone('hips').getWorldPosition(belt);
      belt.x -= Math.cos(motion.facing) * 0.24;
      belt.z += Math.sin(motion.facing) * 0.24;
      belt.y += 0.12;
      anchor.lerp(belt, this.bow);
    }
    this.lantern.update(anchor, motion.facing, player.embers, player.lanternExposed, frameMs);
    this.dresser.update(player.lanternExposed);
  }

  private updateEnemy(actor: ActorView, view: WorldView, alpha: number, frameMs: number): void {
    let enemy = this.enemies.get(actor.id);
    if (!enemy) {
      const pair = this.createPair(actorModel(actor.defId, this.content.actorDef(actor.defId).model), false);
      pair.motion.coilScale = actor.isBoss ? BOSS_COIL : 1;
      enemy = { ...pair, slide: { x: 0, z: 0, t: 1 }, dissolve: 0, stillMs: 0, felledMs: -1, solid: 1 };
      this.tuneStaff(enemy.view, actor);
      this.enemies.set(actor.id, enemy);
      this.root.add(enemy.view.root);
      if (enemy.view.swipe) this.root.add(enemy.view.swipe.mesh);
    }
    const { view: model, motion } = enemy;
    let x = lerp(actor.prevPos.x, actor.pos.x, alpha);
    let z = lerp(actor.prevPos.z, actor.pos.z, alpha);
    const player = view.player;
    const toPlayer = Math.atan2(player.pos.x - x, player.pos.z - z);
    const near = Math.hypot(player.pos.x - x, player.pos.z - z);

    let lookAt: number | null = null;
    if (actor.awareness === 'alerted' || actor.awareness === 'startled') lookAt = toPlayer;
    else if (actor.awareness !== 'unaware' && actor.lastKnown) {
      lookAt = Math.atan2(actor.lastKnown.x - x, actor.lastKnown.z - z);
    } else if (actor.awareness === 'searching' || actor.awareness === 'uneasy' || motion.input.speed < 0.2) {
      // Look around: the clamped sine holds at each side before sweeping back.
      lookAt = motion.facing + Math.max(-0.8, Math.min(0.8, Math.sin(this.time * 0.85 + actor.id * 2.4) * 1.4));
    }
    const def = this.content.actorDef(actor.defId);
    const parries = 'blocksFrontWhenLit' in def && def.blocksFrontWhenLit === true;
    motion.input.guard = parries && actor.awareness === 'alerted' && actor.band === 2 && near < 4.5 && !actor.action;

    const { slide } = enemy;
    if (slide.t < 1) {
      slide.t = Math.min(1, slide.t + frameMs / SLIDE_MS);
      const left = 1 - slide.t * slide.t * (3 - 2 * slide.t);
      x += slide.x * left;
      z += slide.z * left;
    }
    model.root.position.set(x, actor.height, z);
    model.staff?.update(staffStance(actor, motion.input.guard), model.stride.moving, model.stride.phase, actor.hitstopMs > 0 ? 0 : frameMs);
    // The sweep beam leaves the chest: the body must not lag behind it.
    const tau = actor.action?.id === 'kandilci-scan' ? 25 : actor.isBoss ? 130 : 90;
    motion.step(model, actor, this.shapeOf(actor), alpha, enemy.stillMs > 0 ? 0 : frameMs, tau, lookAt);
    enemy.stillMs = Math.max(0, enemy.stillMs - frameMs);
    if (enemy.felledMs >= 0 && actor.hitstopMs <= 0) enemy.felledMs += frameMs;
    model.root.rotation.y = motion.facing + (enemy.felledMs >= 0 ? takedownTwist(enemy.felledMs) : 0);
    model.trail(motion.input.action, motion.input.attackShape, actor.hitstopMs > 0 ? 0 : frameMs);

    // Behind unlit cloth there is nothing to see; a shade without light folds away and re-stitches.
    enemy.solid = approach(enemy.solid, actor.dissolved ? 0 : 1, frameMs, actor.dissolved ? 90 : 60);
    model.root.visible = !actor.veiled && enemy.solid > 0.03;
    if (actor.dissolved || enemy.solid < 0.99) model.model.scale.y = model.spec.scale * Math.max(0.02, enemy.solid);
    else model.model.scale.y = model.spec.scale;

    if (!actor.alive && actor.bodyHidden) {
      enemy.dissolve = Math.min(1.6, enemy.dissolve + frameMs / 900);
      const shade = 1 - 0.88 * Math.max(0, enemy.dissolve - 0.6);
      for (const material of model.materials.all) material.color.copy(material.userData.kfBase).multiplyScalar(shade);
    }
  }

  /** The beat's length follows the patrol pace, the way the sim counts it. */
  private tuneStaff(view: CharacterView, actor: ActorView): void {
    if (!view.staff) return;
    const { steps, stepM } = this.content.balance.perception.staff;
    const pace = this.content.actorDef(actor.defId).speeds.patrol;
    const period = ((steps * stepM) / Math.max(0.1, pace)) * 1000;
    view.staff.setPeriod(period, ((actor.id * 0.37) % 1) * period);
  }

  private seat(targetId: number, view: WorldView): void {
    const enemy = this.enemies.get(targetId);
    const actor = view.actors.find((a) => a.id === targetId);
    if (!enemy || !actor) return;
    this.takedown.begin(enemy.view);
    enemy.felledMs = 0;
    const at = enemy.view.root.position;
    enemy.slide.x = at.x - actor.pos.x;
    enemy.slide.z = at.z - actor.pos.z;
    enemy.slide.t = 0;
    enemy.motion.flash = this.flashScale;
    enemy.motion.flinch = 1;
  }
}
