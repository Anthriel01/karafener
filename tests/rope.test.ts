/** v0.1: cut the rope and the lamp is out for good, with no ember and a loud fall. */
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import type { LevelDef } from '../src/sim/contracts/level';
import { EAST, guardAt, lampAt, level, setup, SOUTH } from './aiFixtures';

const hung = (patch: Partial<LevelDef> = {}) =>
  level({
    playerStart: { pos: { x: 12, z: 11 }, facing: Math.PI },
    lamps: [{ ...lampAt('rope', 12, 10), rope: true }, lampAt('plain', 13, 11)],
    spawns: [guardAt('g', 12, 18, SOUTH)],
    ...patch,
  });

describe('rope lamps', () => {
  it('a dagger within 1.2 m cuts the rope: dark for good, no ember, 12 m of noise', () => {
    const { world, step, run, of } = setup(hung());
    step({ attack: true, aim: { x: 12, z: 10 } });
    run(0.5, { aim: { x: 12, z: 10 } });
    const lamp = world.lamp('rope')!;
    expect(lamp).toMatchObject({ lit: false, cut: true, wicks: 0 });
    expect(of('lamp:cut')).toMatchObject([{ lampId: 'rope' }]);
    expect(of('noise').filter((e) => e.kind === 'lamp')).toMatchObject([{ radius: 12 }]);
    expect(world.player.embers).toBe(0);
    expect(world.relightLamp('rope', null)).toBe(false);
    expect(world.actors[0]!.awareness).toBe('suspicious');
  });

  it('leaves a lamp without a rope alone, and a rope out of reach', () => {
    const { world, step, run, of } = setup(hung({ playerStart: { pos: { x: 12, z: 12 }, facing: Math.PI } }));
    step({ attack: true, aim: { x: 12, z: 10 } });
    run(0.5);
    step({ attack: true, aim: { x: 13, z: 11 } });
    run(0.5);
    expect(world.lamps.map((l) => l.lit)).toEqual([true, true]);
    expect(of('lamp:cut')).toEqual([]);
  });

  it('an arrow through the rope cuts it and is spent there', () => {
    const { world, run, of } = setup(hung({ playerStart: { pos: { x: 4, z: 10 }, facing: EAST } }));
    world.player.embers = 1;
    const aim = { x: 12, z: 10 };
    run(1.1, { shoot: true, aim });
    run(1, { aim });
    expect(world.lamp('rope')).toMatchObject({ lit: false, cut: true });
    expect(of('lamp:cut')).toHaveLength(1);
    expect(world.projectiles).toHaveLength(0);
    expect(world.lightPools).toHaveLength(0);
  });

  it('hangs at most a third of a room on ropes', () => {
    for (const room of content.levels.all()) {
      const roped = room.lamps.filter((l) => l.rope).length;
      expect(roped * 3, room.id).toBeLessThanOrEqual(room.lamps.length);
    }
  });
});
