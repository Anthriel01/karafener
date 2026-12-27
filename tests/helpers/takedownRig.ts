/** Plays a takedown the way CharacterLayer does, without a GPU, and measures the two bodies. */
import { Line3, Vector3, type Object3D } from 'three';
import { balance } from '../../src/content/balance';
import { CHARACTER_MODELS } from '../../src/content/animsets/data/models';
import { TakedownGrip, takedownTwist } from '../../src/render/characters/takedownGrip';
import type { ActionView, BodyView } from '../../src/sim/contracts/view';
import { createPuppet, type Puppet, type Skeleton } from './animRig';

/** A KayKit head as a ball, in head-bone units: centre above the joint and radius. */
const HEAD_LIFT = 0.37;
const HEAD_RADIUS = 0.55;
/** Trunk and limb thickness off the bone line, model units (the pack's median vertex distance). */
const TORSO_RADIUS = 0.34;
const ARM_RADIUS = 0.13;

export interface Frame {
  ms: number;
  /** Gap between the two head balls, metres; negative is one inside the other. */
  gap: number;
  /** Hero head centre against the victim's shoulder, metres; negative is below. */
  overShoulder: number;
  /** Hero's head against the victim's trunk and arms, and the victim's head against the hero's. */
  heroHead: number;
  victimHead: number;
  /** Which part is closest in each, for tuning. */
  near: string;
  /** Free hand to the victim's mouth, and dagger point to its back, metres. */
  hand: number;
  blade: number;
}

const bone = (puppet: Puppet, name: string): Object3D => puppet.view.model.getObjectByName(name)!;
const world = (puppet: Puppet, name: string, x = 0, y = 0, z = 0): Vector3 => bone(puppet, name).localToWorld(new Vector3(x, y, z));

const headBall = (puppet: Puppet): Vector3 => world(puppet, 'head', 0, HEAD_LIFT);

/**
 * How clear `head` (of `from`) stays of the trunk and arms of `of`. The hero's clamping hand is on
 * the victim's mouth on purpose, so its forearm is only taken up to the wrist.
 */
function clearance(from: Puppet, fromScale: number, of: Puppet, ofScale: number, clamping: boolean): [number, string] {
  const head = headBall(from);
  const at = (name: string): Vector3 => world(of, name);
  const neck = at('head').lerp(at('hips'), 0.2);
  const parts: [string, Vector3, Vector3, number][] = [['torso', at('hips'), neck, TORSO_RADIUS]];
  for (const side of ['l', 'r']) {
    const elbow = at(`lowerarm${side}`);
    const hand = at(`handslot${side}`);
    if (clamping && side === 'l') hand.lerpVectors(elbow, hand, 0.6);
    const thick = ARM_RADIUS * of.view.model.getObjectByName(`upperarm${side}`)!.scale.x;
    parts.push([`upper${side}`, at(`upperarm${side}`), elbow, thick], [`fore${side}`, elbow, hand, thick]);
  }
  const point = new Vector3();
  let best: [number, string] = [Infinity, ''];
  for (const [name, a, b, radius] of parts) {
    const gap = new Line3(a, b).closestPointToPoint(head, true, point).distanceTo(head) - HEAD_RADIUS * fromScale - radius * ofScale;
    if (gap < best[0]) best = [gap, name];
  }
  return best;
}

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

    const heads = [headBall(hero), headBall(victim)] as const;
    const [heroHead, hisPart] = clearance(hero, scale[0], victim, scale[1], false);
    const [victimHead, myPart] = clearance(victim, scale[1], hero, scale[0], true);
    const tip = world(hero, 'handslotr', 0, 0.98);
    frames.push({
      ms,
      gap: heads[0].distanceTo(heads[1]) - HEAD_RADIUS * (scale[0] + scale[1]),
      overShoulder: heads[0].y - world(victim, 'upperarml').y,
      heroHead,
      victimHead,
      near: `${hisPart}/${myPart}`,
      hand: world(hero, 'handslotl').distanceTo(world(victim, 'head', 0.14, 0.2, 0.52)),
      blade: tip.distanceTo(world(victim, 'chest', 0.12, 0.02, -0.14)),
    });
  }
  return frames;
}
