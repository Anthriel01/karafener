/** v0.1: the watchman's staff, the missed beat and the body that only light gives away. */
import { describe, expect, it } from 'vitest';
import { PLAYER_ID } from '../src/sim';
import type { SimWorld } from '../src/sim/contracts/world';
import { EAST, guardAt, lampAt, level, setup, SOUTH, WEST } from './aiFixtures';

const strike = (world: SimWorld, index: number) =>
  world.emit('request:damage', {
    sourceId: PLAYER_ID, targetId: world.actors[index]!.id, attackId: 'dagger-1', damage: 999, hitstopMs: 0, kind: 'hazard',
  });

const beat = level({
  spawns: [
    {
      ...guardAt('walker', 8, 4, EAST),
      patrol: [{ pos: { x: 8, z: 4 }, waitMs: 2000 }, { pos: { x: 18, z: 4 }, waitMs: 2000 }],
    },
    guardAt('sentry', 8, 10, SOUTH),
    guardAt('bolt', 18, 10, SOUTH, 'arbaletci'),
  ],
});

describe('watchman staff', () => {
  it('strikes every 1.6 to 2.2 s on patrol, walking or waiting; a crossbowman has none', () => {
    const { world, run, of } = setup(beat);
    run(20);
    const [walker, sentry, bolt] = world.actors;
    for (const actor of [walker!, sentry!]) {
      const ticks = of('staff:strike').filter((e) => e.actorId === actor.id).map((e) => e.tick);
      expect(ticks.length).toBeGreaterThanOrEqual(8);
      for (let i = 1; i < ticks.length; i++) {
        const gap = (ticks[i]! - ticks[i - 1]!) / 60;
        expect(gap).toBeGreaterThanOrEqual(1.6);
        expect(gap).toBeLessThanOrEqual(2.2);
      }
    }
    expect(of('staff:strike').filter((e) => e.actorId === bolt!.id)).toEqual([]);
    expect(of('staff:strike')[0]!.pos).toBeDefined();
  });

  it('stops at once when the watchman grows suspicious', () => {
    const { world, run, of } = setup(beat);
    run(5);
    const sentry = world.actors[1]!;
    world.makeNoise({ x: 8, z: 13 }, 8, PLAYER_ID, 'arrow');
    run(0.2);
    expect(sentry.awareness).toBe('suspicious');
    const before = of('staff:strike').filter((e) => e.actorId === sentry.id).length;
    run(2.5);
    expect(of('staff:strike').filter((e) => e.actorId === sentry.id)).toHaveLength(before);
  });
});

describe('missed beat', () => {
  const pair = level({
    spawns: [
      guardAt('silent', 8, 8, WEST),
      guardAt('friend', 16, 8, EAST),
      guardAt('far', 23, 18, SOUTH),
      guardAt('bolt', 8, 3, SOUTH, 'arbaletci'),
    ],
  });

  it('brings the nearest colleague within earshot, but not before 12 s', () => {
    const { world, run, of } = setup(pair);
    const [silent, friend, far, bolt] = world.actors;
    strike(world, 0);
    run(11.5);
    expect(of('staff:missed')).toEqual([]);
    expect(friend!.awareness).toBe('unaware');
    run(1);
    expect(of('staff:missed')).toMatchObject([{ actorId: friend!.id, silentId: silent!.id }]);
    expect(friend!.awareness).toBe('suspicious');
    expect([far!.awareness, bolt!.awareness]).toEqual(['unaware', 'unaware']);
    run(8);
    expect(Math.hypot(friend!.pos.x - 8, friend!.pos.z - 8)).toBeLessThan(2);
    expect(of('staff:missed')).toHaveLength(1);
  });

  it('stays quiet when nobody is within 14 m', () => {
    const { run, of, world } = setup(level({ spawns: [guardAt('silent', 2, 2, WEST), guardAt('far', 22, 2, EAST)] }));
    strike(world, 0);
    run(20);
    expect(of('staff:missed')).toEqual([]);
  });
});

describe('a body and its light band', () => {
  const room = level({
    lamps: [lampAt('a', 12, 8)],
    spawns: [guardAt('fallen', 12, 9, SOUTH), guardAt('walker', 12, 15, Math.PI)],
  });

  it('is found only once the light is back', () => {
    const { world, run } = setup(room);
    const walker = world.actors[1]!;
    world.snuffLamp('a', walker.id);
    strike(world, 0);
    run(2);
    expect(walker.awareness).toBe('unaware');
    world.relightLamp('a', null);
    run(1);
    expect(walker.awareness).toBe('searching');
  });
});
