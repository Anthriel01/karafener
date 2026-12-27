/**
 * The two figures the sim draws outside `actors`: the karakoncolos of the long dark and the stolen
 * shadow behind Hayalî's curtain.
 */
import type { Group } from 'three';
import { CHARACTER_MODELS } from '../../content/animsets/data/models';
import { lerp } from '../../core/math';
import { BEAST_SWIPE } from '../anim/armMoves';
import { TICK_MS } from '../../sim/contracts/types';
import type { ActionView, BodyView, WorldView } from '../../sim/contracts/view';
import type { CharacterView } from './CharacterView';
import { BodyMotion } from './motion';

export type Phantom = 'karakoncolos' | 'calinmis-golge';

interface Body {
  view: CharacterView;
  motion: BodyMotion;
  /** The sim's view of it, rewritten in place each frame. */
  as: { -readonly [K in keyof BodyView]: BodyView[K] } & { velocity: { x: number; z: number } };
  /** 0 gone, 1 standing. */
  solid: number;
}

interface Source {
  pos: BodyView['pos'];
  prevPos: BodyView['pos'];
  facing: number;
  action: ActionView | null;
  frozen: boolean;
}

export class Phantoms {
  private readonly bodies = new Map<Phantom, Body>();
  private readonly beast: Source = { pos: { x: 0, z: 0 }, prevPos: { x: 0, z: 0 }, facing: 0, action: null, frozen: false };
  private readonly blow: { -readonly [K in keyof ActionView]: ActionView[K] } = {
    id: 'swipe',
    phase: 'windup',
    elapsedMs: Infinity,
    durations: BEAST_SWIPE,
  };

  constructor(
    private readonly root: Group,
    private readonly create: (key: Phantom) => CharacterView,
  ) {
    // Both stand by unseen from the first frame. Between them they wear every kind of character material
    // that a room may lack at first, so nobody who appears in mid-fight stops the game to link shaders.
    this.spawn('karakoncolos');
    this.spawn('calinmis-golge');
  }

  view(key: Phantom): CharacterView | undefined {
    return this.bodies.get(key)?.view;
  }

  /** It has reached the player. */
  swipe(): void {
    this.blow.elapsedMs = 0;
  }

  update(world: WorldView, alpha: number, frameMs: number): void {
    const beast = world.zemheri?.beast ?? null;
    if (beast) {
      this.beast.pos = beast.pos;
      this.beast.prevPos = beast.prevPos;
      this.beast.facing = beast.facing;
    }
    const { windup, active, recover } = BEAST_SWIPE;
    const t = (this.blow.elapsedMs += frameMs);
    this.blow.phase = t < windup ? 'windup' : t < windup + active ? 'active' : 'recover';
    this.beast.action = t < windup + active + recover ? this.blow : null;
    this.place('karakoncolos', beast ? this.beast : null, world, alpha, frameMs);
    this.place('calinmis-golge', world.shadowStage?.shadow ?? null, world, alpha, frameMs);
  }

  private place(key: Phantom, source: Source | null, world: WorldView, alpha: number, frameMs: number): void {
    const body = this.bodies.get(key)!;
    if (!source && !body.view.root.visible) return;
    body.solid += ((source ? 1 : 0) - body.solid) * (1 - Math.exp(-frameMs / 120));
    body.view.root.visible = body.solid > 0.03;
    // It sinks into the floor when the light takes it.
    body.view.model.scale.y = CHARACTER_MODELS[key]!.scale * Math.max(0.02, body.solid);
    if (!source) return;
    const { as } = body;
    as.pos = source.pos;
    as.prevPos = source.prevPos;
    as.facing = source.facing;
    as.action = source.action;
    as.velocity.x = ((source.pos.x - source.prevPos.x) * 1000) / TICK_MS;
    as.velocity.z = ((source.pos.z - source.prevPos.z) * 1000) / TICK_MS;
    as.height = world.player.height;
    body.view.root.position.set(lerp(source.prevPos.x, source.pos.x, alpha), as.height, lerp(source.prevPos.z, source.pos.z, alpha));
    // Its owner was in the dark: it stands as it was.
    const shape = source.action ? 'arc' : null;
    body.motion.step(body.view, as, shape, alpha, source.frozen ? 0 : frameMs, 90, null);
    body.view.root.rotation.y = body.motion.facing;
    body.view.trail(body.motion.input.action, body.motion.input.attackShape, source.frozen ? 0 : frameMs);
  }

  private spawn(key: Phantom): void {
    const view = this.create(key);
    view.root.visible = false;
    view.showProp('bow', false);
    view.showProp('arrow', false);
    this.root.add(view.root);
    if (view.swipe) this.root.add(view.swipe.mesh);
    const body: Body = {
      view,
      motion: new BodyMotion(),
      solid: 0,
      as: {
        id: -1,
        pos: { x: 0, z: 0 },
        prevPos: { x: 0, z: 0 },
        height: 0,
        facing: 0,
        velocity: { x: 0, z: 0 },
        radius: 0.4,
        hp: 1,
        maxHp: 1,
        alive: true,
        action: null,
        sneaking: false,
        hitstopMs: 0,
        band: 2,
      },
    };
    this.bodies.set(key, body);
  }

  /** A new room: the old figures go with the old one. */
  dispose(): void {
    for (const body of this.bodies.values()) body.view.dispose();
    this.bodies.clear();
  }
}
