import { readFileSync, statSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import type { CharacterAnimSet } from '../src/content/animsets/data/define';
import { CHARACTER_MODELS } from '../src/content/animsets/data/models';
import type { BossDef } from '../src/sim/contracts/content';
import { legHeading, mixGait } from '../src/render/anim/locomotion';
import {
  applyOffset,
  captureOffset,
  createPose,
  decayWeight,
  descendantMask,
  keepTorsoAim,
  mixPose,
  type Pose,
} from '../src/render/anim/pose';
import { warpTime } from '../src/render/anim/timewarp';

const DIR = 'assets/models/characters';

/** Animation names from the JSON chunk of a binary glTF (12-byte header, then chunk length and type). */
function clipNames(path: string): Set<string> {
  const data = readFileSync(path);
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12))) as { animations?: { name: string }[] };
  return new Set((json.animations ?? []).map((a) => a.name));
}

const sets = content.animsets.all() as CharacterAnimSet[];
const actors = [...content.enemies.all(), ...content.bosses.all()];

describe('animsets against the shipped GLBs', () => {
  const shipped = clipNames(`${DIR}/anims.glb`);

  it.each(sets.map((s) => [s.id, s] as const))('%s only names clips that are shipped', (_id, set) => {
    for (const [action, def] of Object.entries(set.actions)) {
      expect(shipped.has(def.clip), `${action}: ${def.clip}`).toBe(true);
      if (def.then) expect(set.actions[def.then], `${action} → ${def.then}`).toBeDefined();
    }
  });

  it('animates every attack an actor can use', () => {
    for (const actor of actors) {
      const set = content.animsets.get(actor.animset) as CharacterAnimSet;
      const phases = (actor as Partial<BossDef>).phases ?? [];
      const attacks = [...actor.attacks, ...phases.flatMap((phase) => phase.attacks)];
      for (const id of attacks) {
        const key = set.actions[id] ? id : `attack:${content.attacks.get(id).shape.kind}`;
        expect(set.actions[key], `${actor.id}: ${id}`).toBeDefined();
      }
    }
  });

  it('has the reactions every guard needs', () => {
    for (const enemy of content.enemies.all()) {
      const set = content.animsets.get(enemy.animset) as CharacterAnimSet;
      for (const key of ['idle', 'walk', 'run', 'hurt', 'stagger', 'takedown-victim', 'death']) {
        expect(set.actions[key], `${enemy.id}: ${key}`).toBeDefined();
      }
    }
  });

  it('ships a model for every character and stays inside the 6 MB budget', () => {
    for (const model of Object.values(CHARACTER_MODELS)) {
      expect(statSync(`${DIR}/${model.file}.glb`).size).toBeGreaterThan(0);
      content.animsets.get(model.animset);
    }
    const total = readdirSync(DIR).reduce((sum, file) => sum + statSync(`${DIR}/${file}`).size, 0);
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });
});

describe('time warp', () => {
  const spec = { start: 0.1, apex: 0.3, contact: 0.5, follow: 0.7, end: 0.9 };
  const phases = { windup: 400, active: 100, recover: 300 };

  it('lands the contact frame exactly on the start of the active window', () => {
    expect(warpTime(0, phases, spec)).toBeCloseTo(0.1);
    expect(warpTime(400, phases, spec)).toBeCloseTo(0.5);
    expect(warpTime(500, phases, spec)).toBeCloseTo(0.7);
    expect(warpTime(800, phases, spec)).toBeCloseTo(0.9);
    expect(warpTime(5000, phases, spec)).toBeCloseTo(0.9);
  });

  it('reaches the wind-back early and never runs backwards', () => {
    expect(warpTime(240, phases, spec)).toBeCloseTo(0.3);
    let last = 0;
    for (let ms = 0; ms <= 900; ms += 5) {
      const at = warpTime(ms, phases, spec);
      expect(at).toBeGreaterThanOrEqual(last - 1e-9);
      last = at;
    }
  });

  it('survives empty phases and unordered markers', () => {
    const none = { windup: 0, active: 0, recover: 0 };
    expect(Number.isFinite(warpTime(0, none, { contact: 0.5 }))).toBe(true);
    expect(warpTime(400, phases, { contact: 0.2, apex: 0.8, follow: 0.1 })).toBeCloseTo(0.2);
  });
});

/** root(0) → hips(1) → spine(2) → head(3), and hips → leg(4). */
const PARENTS = [-1, 0, 1, 2, 1];
const yaw = (pose: Pose, bone: number, angle: number): void => {
  pose.q.set([0, Math.sin(angle / 2), 0, Math.cos(angle / 2)], bone * 4);
};
const yawOf = (pose: Pose, bone: number): number => 2 * Math.atan2(pose.q[bone * 4 + 1]!, pose.q[bone * 4 + 3]!);

describe('pose maths', () => {
  it('masks a bone and everything below it', () => {
    expect(Array.from(descendantMask(PARENTS, 2))).toEqual([0, 0, 1, 1, 0]);
  });

  it('layers only the masked bones and leaves the hips to the legs', () => {
    const base = createPose(5);
    const layer = createPose(5);
    for (let bone = 0; bone < 5; bone++) yaw(layer, bone, 1);
    layer.hips.set([1, 2, 3]);
    mixPose(base, layer, 1, descendantMask(PARENTS, 2));
    expect([0, 1, 2, 3, 4].map((b) => Math.round(yawOf(base, b)))).toEqual([0, 0, 1, 1, 0]);
    expect(Array.from(base.hips)).toEqual([0, 0, 0]);
  });

  it('starts a transition on the previous pose and ends on the new one', () => {
    const previous = createPose(5);
    const target = createPose(5);
    const offset = createPose(5);
    yaw(previous, 3, 1.2);
    previous.hips.set([0, 1, 0]);
    yaw(target, 3, -0.4);
    captureOffset(offset, previous, target);

    const shown = createPose(5);
    shown.q.set(target.q);
    applyOffset(shown, offset, decayWeight(0, 100));
    expect(yawOf(shown, 3)).toBeCloseTo(1.2);
    expect(shown.hips[1]).toBeCloseTo(1);

    shown.q.set(target.q);
    shown.hips.set(target.hips);
    applyOffset(shown, offset, decayWeight(100, 100));
    expect(yawOf(shown, 3)).toBeCloseTo(-0.4);
    expect(shown.hips[1]).toBe(0);
  });

  it('decays smoothly from 1 to 0', () => {
    expect(decayWeight(0, 200)).toBe(1);
    expect(decayWeight(100, 200)).toBeCloseTo(0.5);
    expect(decayWeight(999, 200)).toBe(0);
    expect(decayWeight(0, 0)).toBe(0);
  });

  it('keeps an aim on target when the layer was authored on turned hips', () => {
    const out = createPose(5);
    const layer = createPose(5);
    yaw(out, 1, 0.2);
    yaw(layer, 1, -0.9);
    yaw(layer, 2, 0.9);
    mixPose(out, layer, 1, descendantMask(PARENTS, 2));
    keepTorsoAim(out, layer, 1, 2);
    expect(yawOf(out, 1) + yawOf(out, 2)).toBeCloseTo(yawOf(layer, 1) + yawOf(layer, 2));
  });
});

describe('locomotion', () => {
  const walk = { duration: 1, stride: 1 };
  const run = { duration: 0.8, stride: 4 };
  const mix = { move: 0, run: 0, rate: 0 };

  it('turns the cycle at the pace the feet actually cover', () => {
    mixGait(mix, 1, walk, run);
    expect(mix).toEqual({ move: 1, run: 0, rate: 1 });
    mixGait(mix, 4, walk, run);
    expect(mix.run).toBe(1);
    expect(mix.rate).toBeCloseTo(4 / (run.stride * run.duration));
    mixGait(mix, 0, walk, run);
    expect(mix.move).toBe(0);
    expect(mix.rate).toBe(0);
  });

  it('switches to backpedalling with hysteresis', () => {
    const heading = { back: false, hipYaw: 0 };
    expect(legHeading(heading, 1.7).back).toBe(false);
    expect(legHeading(heading, 2.2).back).toBe(true);
    expect(legHeading(heading, 1.7).back).toBe(true);
    expect(legHeading(heading, Math.PI).hipYaw).toBeCloseTo(0);
  });
});
