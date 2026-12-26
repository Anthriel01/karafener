/**
 * The feet must hold the floor. Drives the real render pipeline on the shipped skeleton and measures
 * the horizontal travel of grounded soles against the travel of the body.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { balance } from '../src/content/balance';
import { content } from '../src/content';
import { CHARACTER_MODELS, characterModel } from '../src/content/animsets/data/models';
import { createPuppet, loadSkeleton, measureSlide, readContact, stepPuppet, type Puppet, type Skeleton } from './helpers/animRig';

let skeleton: Skeleton;
beforeAll(async () => {
  skeleton = await loadSkeleton();
});

const SIDE = Math.PI / 2;
const BACK = Math.PI;
const { runSpeed, sneakSpeed } = balance.player;

/** [name, model, m/s, travel angle, sneaking] */
const HERO: [string, string, number, number, boolean][] = [
  ['sneak', 'hero', sneakSpeed, 0, true],
  ['sneak sideways', 'hero', sneakSpeed, SIDE, true],
  ['sneak back', 'hero', sneakSpeed, BACK, true],
  ['drawing', 'hero', runSpeed * 0.5, 0, false],
  ['run', 'hero', runSpeed, 0, false],
  ['run sideways', 'hero', runSpeed, SIDE, false],
  ['run back', 'hero', runSpeed, BACK, false],
];

const ACTORS = [...content.enemies.all(), ...content.bosses.all()].flatMap((actor) => {
  const speeds = [...new Set([actor.speeds.patrol, actor.speeds.chase])].filter((s) => s > 0);
  return speeds.map((speed): [string, string, number, number, boolean] => [`${actor.id} at ${speed}`, CHARACTER_MODELS[actor.id] ? actor.id : actor.model, speed, 0, false]);
});
/** Not actors, but they walk: the winter thing hunting at its own pace. */
ACTORS.push(['karakoncolos at 2.4', 'karakoncolos', balance.late.zemheri.speed, 0, false]);

describe('planted feet', () => {
  it.each([...HERO, ...ACTORS])('%s slides less than 8 %%', (_name, model, speed, angle, sneaking) => {
    const spec = characterModel(model);
    // Bodies that float or drag themselves are not on this gait.
    if (spec.legless) return;
    const result = measureSlide(createPuppet(skeleton, model), { speed, angle, sneaking });
    expect(result.slide).toBeLessThan(0.08);
    expect(result.support).toBeLessThan(0.08);
    // It is not cheating by hovering, nor digging in.
    expect(result.grounded).toBeGreaterThan(0.7);
    expect(result.sink).toBeLessThan(0.02);
    expect(result.cadence).toBeGreaterThan(1.5);
    expect(result.cadence).toBeLessThan(6.5);
  });

  /** The farthest a sole that stays on the floor moves in one frame, metres. */
  const scrape = (puppet: Puppet, frames: number, step: (frame: number) => void): number => {
    let previous = readContact(puppet);
    let worst = 0;
    for (let frame = 0; frame < frames; frame++) {
      step(frame);
      const now = readContact(puppet);
      for (let foot = 0; foot < 2; foot++) {
        // The pivot of a rolling foot is the point that moves least.
        let pivot = Infinity;
        for (let k = 0; k < 3; k++) {
          const a = previous.points[foot]![k]!;
          const b = now.points[foot]![k]!;
          if (a.y < 0.012 && b.y < 0.012) pivot = Math.min(pivot, Math.hypot(b.x - a.x, b.z - a.z));
        }
        if (pivot < Infinity) worst = Math.max(worst, pivot);
      }
      previous = now;
    }
    return worst;
  };

  it('turns on the spot by stepping, never by spinning a planted sole', () => {
    const puppet = createPuppet(skeleton, 'hero');
    const body = { x: 0, z: 0 };
    stepPuppet(puppet, body, { speed: 0 });
    let steps = 0;
    const down = [true, true];
    const worst = scrape(puppet, 180, (frame) => {
      stepPuppet(puppet, body, { speed: 0, facing: Math.min(Math.PI, frame * 0.05) });
      // One foot at a time: the other always carries the weight.
      expect(puppet.view.stride.footDown(0) || puppet.view.stride.footDown(1)).toBe(true);
      for (let foot = 0; foot < 2; foot++) {
        const now = puppet.view.stride.footDown(foot);
        if (down[foot] && !now) steps++;
        down[foot] = now;
      }
    });
    expect(steps).toBeGreaterThanOrEqual(3);
    expect(worst).toBeLessThan(0.02);
  });

  it('settles both feet under the body after stopping', () => {
    const puppet = createPuppet(skeleton, 'hero');
    const body = { x: 0, z: 0 };
    for (let i = 0; i < 70; i++) stepPuppet(puppet, body, { speed: runSpeed });
    for (let i = 0; i < 60; i++) stepPuppet(puppet, body, { speed: 0 });
    const contact = readContact(puppet);
    for (const sole of contact.points) {
      expect(sole[0]!.y).toBeLessThan(0.012);
      expect(sole[2]!.y).toBeLessThan(0.012);
      expect(Math.abs(sole[1]!.z - body.z)).toBeLessThan(0.3);
    }
    // And once settled it stands still.
    const worst = scrape(puppet, 60, () => stepPuppet(puppet, body, { speed: 0 }));
    expect(worst).toBeLessThan(0.002);
  });
});
