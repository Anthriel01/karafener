/** Frozen figures in the world: where the hunters think you are, dash soot, and death shadows. */
import { Group } from 'three';
import { HERO_MODEL } from '../../content/animsets/data/models';
import type { ActorView, WorldView } from '../../sim/contracts/view';
import { createPose } from '../anim/pose';
import type { CharacterAssets } from './assets';
import type { CharacterView } from './CharacterView';
import { createGhost, type Ghost } from './ghosts';
import { approach } from './motion';

const SMEAR_GHOSTS = 3;
const ECHO_GHOSTS = 3;
const SMEAR_EVERY_MS = 55;
const SMEAR_LIFE_MS = 260;

export class Silhouettes {
  readonly root = new Group();
  private readonly lastKnown: Ghost;
  private readonly soot: (Ghost & { age: number })[] = [];
  private readonly echoes: Ghost[] = [];
  private readonly lastKnownAt = { x: NaN, z: NaN };
  private left = 0;
  private timer = 0;
  private next = 0;
  private time = 0;

  constructor(assets: CharacterAssets) {
    const template = assets.models.get(HERO_MODEL.file)!;
    this.lastKnown = createGhost(template, HERO_MODEL.scale, 0xbfb39a);
    for (let i = 0; i < SMEAR_GHOSTS; i++) this.soot.push({ ...createGhost(template, HERO_MODEL.scale, 0x05090a), age: 1e9 });
    const crouch = createPose(assets.clips.rig.names.length);
    assets.clips.sample('Crouching', 0.02, crouch);
    for (let i = 0; i < ECHO_GHOSTS; i++) {
      const ghost = createGhost(template, HERO_MODEL.scale, 0xe0a03a);
      assets.clips.rig.names.forEach((name, bone) => ghost.root.getObjectByName(name)?.quaternion.fromArray(crouch.q, bone * 4));
      ghost.root.getObjectByName('hips')?.position.fromArray(crouch.hips);
      this.echoes.push(ghost);
    }
    this.root.add(this.lastKnown.root, ...this.soot.map((g) => g.root), ...this.echoes.map((g) => g.root));
  }

  /** The soot copies, whose colour is a look (looks.ts). */
  get trail(): readonly Ghost[] {
    return this.soot;
  }

  /** Starts a trail of soot copies behind a shadow step. */
  smear(): void {
    this.left = SMEAR_GHOSTS;
    this.timer = 0;
  }

  update(view: WorldView, hero: CharacterView, frameMs: number): void {
    this.time += frameMs / 1000;
    this.timer -= frameMs;
    if (this.left > 0 && this.timer <= 0) {
      const ghost = this.soot[this.next]!;
      this.next = (this.next + 1) % this.soot.length;
      ghost.capture(hero.model, hero.root);
      ghost.age = 0;
      this.left--;
      this.timer = SMEAR_EVERY_MS;
    }
    for (const ghost of this.soot) {
      ghost.age += frameMs;
      const opacity = 0.6 * Math.max(0, 1 - ghost.age / SMEAR_LIFE_MS);
      ghost.material.opacity = opacity;
      ghost.root.visible = opacity > 0.01;
    }
    this.updateEchoes(view);
    this.updateLastKnown(view, hero, frameMs);
  }

  private updateEchoes(view: WorldView): void {
    view.echoes.forEach((echo, i) => {
      const ghost = this.echoes[i];
      if (!ghost) return;
      ghost.root.visible = true;
      ghost.root.position.set(echo.pos.x, 0, echo.pos.z);
      ghost.material.opacity = 0.2 + 0.08 * Math.sin(this.time * 2.4 + i);
    });
    for (let i = view.echoes.length; i < this.echoes.length; i++) this.echoes[i]!.root.visible = false;
  }

  private updateLastKnown(view: WorldView, hero: CharacterView, frameMs: number): void {
    let hunter: ActorView | null = null;
    for (const actor of view.actors) {
      if (!actor.alive || !actor.lastKnown) continue;
      if (actor.awareness !== 'searching' && actor.awareness !== 'alerted') continue;
      if (!hunter || actor.suspicion > hunter.suspicion) hunter = actor;
    }
    const at = hunter?.lastKnown ?? null;
    const player = view.player;
    const wanted = at !== null && Math.hypot(at.x - player.pos.x, at.z - player.pos.z) > 1.1;
    if (wanted && !(Math.hypot(at.x - this.lastKnownAt.x, at.z - this.lastKnownAt.z) < 0.6)) {
      this.lastKnownAt.x = at.x;
      this.lastKnownAt.z = at.z;
      this.lastKnown.capture(hero.model, hero.root);
      this.lastKnown.root.position.set(at.x, player.height, at.z);
    }
    const material = this.lastKnown.material;
    material.opacity = approach(material.opacity, wanted ? 0.28 : 0, frameMs, 150);
    this.lastKnown.root.visible = material.opacity > 0.02;
  }
}
