/** Plays a takedown the way CharacterLayer does, without a GPU, and measures the two bodies. */
import { Vector3, type Object3D } from 'three';
import { balance } from '../../src/content/balance';
import { CHARACTER_MODELS } from '../../src/content/animsets/data/models';
import { TakedownGrip, takedownTwist } from '../../src/render/characters/takedownGrip';
import type { ActionView, BodyView } from '../../src/sim/contracts/view';
import { createPuppet, type Puppet, type Skeleton } from './animRig';

/** A KayKit head as a ball, in head-bone units: centre above the joint and radius. */
const HEAD_LIFT = 0.37;
const HEAD_RADIUS = 0.55;

export interface Frame {
  ms: number;
  /** Gap between the two head balls, metres; negative is one inside the other. */
  gap: number;
  /** Hero head centre against the victim's shoulder, metres; negative is below. */
  overShoulder: number;
  /** Free hand to the victim's mouth, and dagger point to its back, metres. */
  hand: number;
  blade: number;
}

const bone = (puppet: Puppet, name: string): Object3D => puppet.view.model.getObjectByName(name)!;
const world = (puppet: Puppet, name: string, x = 0, y = 0, z = 0): Vector3 => bone(puppet, name).localToWorld(new Vector3(x, y, z));

export function playTakedown(skeleton: Skeleton, victimKey: string, untilMs = 1000): Frame[] {
  const hero = createPuppet(skeleton, 'hero');
  const victim = createPuppet(skeleton, victimKey);
  const grip = new TakedownGrip(hero.view);
  grip.begin(victim.view);
  const { windupMs, activeMs, recoverMs } = balance.combat.takedown;
  const durations = { windup: windupMs, active: activeMs, recover: recoverMs };
  const total = windupMs + activeMs + recoverMs;
  const scale = [CHARACTER_MODELS.hero!.scale, CHARACTER_MODELS[victimKey]!.scale] as const;

  const step = (puppet: Puppet, z: number, action: ActionView | null, alive: boolean, dt: number): void => {
    const body: BodyView = {
      id: 1, pos: { x: 0, z }, prevPos: { x: 0, z }, height: 0, facing: 0, velocity: { x: 0, z: 0 },
      radius: 0.35, hp: 1, maxHp: 1, alive, action, sneaking: false, hitstopMs: 0, band: 2,
    };
    puppet.motion.step(puppet.view, body, null, 1, dt, 60, null);
  };

  const frames: Frame[] = [];
  const dt = 1000 / 60;
  for (let i = 0; i < 30; i++) {
    step(hero, 0, null, true, dt);
    step(victim, balance.combat.takedownAlignM, null, true, dt);
  }
  for (let ms = 0; ms <= untilMs; ms += dt) {
    const action = (id: string): ActionView | null => (ms < total ? { id, phase: 'windup', elapsedMs: ms, durations } : null);
    const struck = action('takedown');
    hero.view.root.position.set(0, 0, 0);
    grip.place(struck, 0, hero.view.root);
    step(hero, 0, struck, true, dt);
    hero.view.root.rotation.y = hero.motion.facing + grip.turn(struck);
    victim.view.root.position.set(0, 0, balance.combat.takedownAlignM);
    step(victim, balance.combat.takedownAlignM, action('takedown-victim'), false, dt);
    victim.view.root.rotation.y = victim.motion.facing + takedownTwist(ms);
    grip.apply(struck);
    hero.view.root.updateWorldMatrix(true, true);
    victim.view.root.updateWorldMatrix(true, true);

    const heads = [world(hero, 'head', 0, HEAD_LIFT), world(victim, 'head', 0, HEAD_LIFT)] as const;
    const tip = world(hero, 'handslotr', 0, 0.98);
    frames.push({
      ms,
      gap: heads[0].distanceTo(heads[1]) - HEAD_RADIUS * (scale[0] + scale[1]),
      overShoulder: heads[0].y - world(victim, 'upperarml').y,
      hand: world(hero, 'handslotl').distanceTo(world(victim, 'head', 0.14, 0.2, 0.52)),
      blade: tip.distanceTo(world(victim, 'chest', 0.12, 0.02, -0.14)),
    });
  }
  return frames;
}
