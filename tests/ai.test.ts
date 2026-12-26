import { describe, expect, it } from 'vitest';
import { PLAYER_ID, TICK_RATE } from '../src/sim';
import type { ActorState } from '../src/sim/contracts/state';
import type { SimWorld } from '../src/sim/contracts/world';
import { EAST, guardAt, lampAt, level, NORTH, setup, SOUTH, WEST } from './aiFixtures';

const actorsOf = (world: SimWorld) => world.actors as [ActorState, ...ActorState[]];
const snuff = (world: SimWorld, id: string) => world.snuffLamp(id, PLAYER_ID);

/** Player far away in the dark, a keeper with its back to its lamp. */
const keeper = level({
  playerStart: { pos: { x: 2, z: 18 }, facing: EAST },
  lamps: [lampAt('a', 14, 6, 'k'), lampAt('b', 20, 14, 'k')],
  spawns: [guardAt('k', 14, 11, SOUTH), guardAt('other', 4, 6, WEST)],
});

describe('lamp keeper', () => {
  it('walks to a snuffed lamp, works four seconds facing it and runs out of wicks', () => {
    const { world, step, until, of } = setup(keeper);
    const [guard] = actorsOf(world);
    const lamp = world.lamp('a')!;
    for (let wicks = 3; wicks > 0; wicks--) {
      snuff(world, 'a');
      let worked = 0;
      let facedLamp = true;
      for (let t = 0; t < 30 * TICK_RATE && !lamp.lit; t++) {
        step();
        if (guard.action?.id !== 'relight') continue;
        worked++;
        const to = Math.atan2(lamp.pos.x - guard.pos.x, lamp.pos.z - guard.pos.z);
        facedLamp &&= Math.abs(Math.atan2(Math.sin(to - guard.facing), Math.cos(to - guard.facing))) < 0.4;
      }
      expect(lamp.lit).toBe(true);
      expect(lamp.wicks).toBe(wicks - 1);
      expect(worked / TICK_RATE).toBeCloseTo(4, 1);
      expect(facedLamp).toBe(true);
      expect(guard.action).toBeNull();
      // Let the alarm ladder cool so only one guard answers next time.
      until(() => false, 46);
    }
    snuff(world, 'a');
    until(() => lamp.lit, 20);
    expect(lamp.lit).toBe(false);
    expect(of('lamp:relit')).toHaveLength(3);
  });

  it('can be interrupted and starts the work over', () => {
    const { world, until, run } = setup(keeper);
    const [guard] = actorsOf(world);
    const lamp = world.lamp('a')!;
    snuff(world, 'a');
    until(() => lamp.relightProgress > 0.5, 20);
    world.emit('hit', {
      sourceId: PLAYER_ID, targetId: guard.id, attackId: 'dagger-1', damage: 12, pos: guard.pos, heavy: false,
    });
    run(0.1);
    expect(lamp.relightProgress).toBe(0);
    expect(guard.action?.id).not.toBe('relight');
    expect(lamp.lit).toBe(false);
    expect(until(() => lamp.lit, 60)).toBeLessThan(60); // calm again, finishes the job
  });

  it('sends one guard, then two, exactly as the preview said', () => {
    const { world, run, of } = setup(keeper);
    const preview = (id: string) => world.services.alert.lampResponders(world, id);

    const first = preview('a');
    expect(first.step).toBe(1);
    expect(first.actorIds).toEqual([world.actors[0]!.id]);
    snuff(world, 'a');
    expect(of('lamp:noticed')).toHaveLength(0); // events drain on step
    run(1);
    expect(of('lamp:noticed').map((e) => e.actorId)).toEqual(first.actorIds);

    const second = preview('b');
    expect(second.step).toBe(2);
    expect(second.actorIds).toHaveLength(1); // the keeper is busy: the other guard takes it
    expect(second.actorIds).toEqual([world.actors[1]!.id]);
    snuff(world, 'b');
    run(0.1);
    expect(of('lamp:noticed').filter((e) => e.lampId === 'b').map((e) => e.actorId)).toEqual(second.actorIds);

    const free = setup(keeper);
    snuff(free.world, 'a');
    free.until(() => free.world.lamp('a')!.lit, 30);
    const together = free.world.services.alert.lampResponders(free.world, 'b');
    expect(together).toEqual({ step: 2, actorIds: free.world.actors.map((a) => a.id) });
    snuff(free.world, 'b');
    free.run(0.1);
    expect(free.of('lamp:noticed').filter((e) => e.lampId === 'b').map((e) => e.actorId)).toEqual(together.actorIds);
  });
});

/** Player in a pool of light with guards around them. */
const brawl = level({
  playerStart: { pos: { x: 12, z: 10 }, facing: EAST },
  lamps: [lampAt('l', 12, 10)],
  spawns: [
    guardAt('n', 12, 6, SOUTH),
    guardAt('s', 12, 14, NORTH),
    guardAt('e', 16, 10, WEST),
    guardAt('w', 8, 10, EAST),
  ],
});

describe('engagement', () => {
  it('lets at most two attack at once while the others circle without overlapping', () => {
    const { world, step, of } = setup(brawl);
    let most = 0;
    let closest = 99;
    for (let t = 0; t < 12 * TICK_RATE; t++) {
      world.player.hp = world.player.maxHp;
      world.player.pos = { x: 12, z: 10 };
      step();
      most = Math.max(most, world.actors.filter((a) => a.action?.id === 'guard-strike' || a.intent.attack).length);
      if (t < 4 * TICK_RATE) continue;
      for (const a of world.actors) {
        for (const b of world.actors) {
          if (a.id < b.id) closest = Math.min(closest, Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z));
        }
      }
    }
    expect(world.actors.every((a) => a.awareness === 'alerted')).toBe(true);
    expect(most).toBe(2);
    expect(of('attack:started').length).toBeGreaterThan(4);
    expect(closest).toBeGreaterThan(0.55);
  });

  it('cools down alerted → searching → uneasy → unaware and searches the trace, not the player', () => {
    const { world, until, run, of } = setup(
      level({
        size: { w: 40, d: 30 },
        playerStart: { pos: { x: 10, z: 10 }, facing: EAST },
        lamps: [lampAt('l', 10, 10)],
        spawns: [guardAt('g', 15, 10, WEST)],
      }),
    );
    const [guard] = actorsOf(world);
    until(() => guard.awareness === 'alerted', 3);
    world.player.pos = { x: 36, z: 26 }; // gone into the dark
    const trace = { ...guard.lastKnown! };
    const toSearching = until(() => guard.awareness === 'searching', 10);
    expect(toSearching).toBeGreaterThan(3.8);
    expect(toSearching).toBeLessThan(4.3);
    run(4);
    expect(Math.hypot(guard.pos.x - trace.x, guard.pos.z - trace.z)).toBeLessThan(5);
    expect(until(() => guard.awareness === 'uneasy', 12)).toBeCloseTo(6, 0);
    expect(until(() => guard.awareness === 'unaware', 15)).toBeCloseTo(8, 0);
    expect(guard.lastKnown).toEqual(trace);
    expect(of('awareness:changed').map((e) => e.to)).toEqual([
      'suspicious', 'startled', 'alerted', 'searching', 'uneasy', 'unaware',
    ]);
  });

  it('finds a body it can see and raises the others', () => {
    const { world, run, of } = setup(
      level({
        lamps: [lampAt('l', 14, 10)],
        spawns: [guardAt('g', 9, 10, EAST), guardAt('dead', 14, 10, EAST), guardAt('h', 6, 14, WEST)],
      }),
    );
    const [guard, body, friend] = world.actors as ActorState[];
    body!.alive = false;
    body!.hp = 0;
    run(0.5);
    expect(guard!.awareness).toBe('searching');
    expect(friend!.awareness).toBe('searching');
    expect(guard!.lastKnown).toEqual(body!.pos);
    run(5);
    expect(of('alarm:shout')).toHaveLength(1);
  });

  it('keeps the crossbow at range and backs off when crowded', () => {
    const { world, run, until } = setup(
      level({
        size: { w: 30, d: 20 },
        playerStart: { pos: { x: 6, z: 10 }, facing: EAST },
        lamps: [lampAt('l', 6, 10)],
        spawns: [guardAt('x', 14, 10, WEST, 'arbaletci')],
      }),
    );
    const [bow] = actorsOf(world);
    const gap = () => Math.hypot(bow.pos.x - world.player.pos.x, bow.pos.z - world.player.pos.z);
    until(() => bow.awareness === 'alerted', 4);
    run(1);
    expect(gap()).toBeGreaterThan(7);
    world.lamp('l')!.pos = { x: 6, z: 10 };
    world.player.pos = { x: bow.pos.x - 2, z: bow.pos.z };
    world.addLightPool({ pos: world.player.pos, radius: 3, intensity: 1, ttlMs: 3000, source: 'effect' });
    const before = { ...bow.pos };
    until(() => {
      world.player.hp = world.player.maxHp;
      return gap() > 4.5;
    }, 6);
    expect(Math.hypot(bow.pos.x - before.x, bow.pos.z - before.z)).toBeGreaterThan(2);
  });
});

/** 40 × 30 m, ten guards on patrol among walls and crates, a dozen lamps. */
const big = level({
  size: { w: 40, d: 30 },
  playerStart: { pos: { x: 3, z: 3 }, facing: EAST },
  blockers: [
    { rect: { x: 10, z: 0, w: 0.5, d: 12 }, height: 'high' },
    { rect: { x: 20, z: 10, w: 0.5, d: 20 }, height: 'high' },
    { rect: { x: 30, z: 0, w: 0.5, d: 18 }, height: 'high' },
    { rect: { x: 13, z: 18, w: 4, d: 3 }, height: 'high' },
    { rect: { x: 24, z: 6, w: 3, d: 1 }, height: 'low' },
    { rect: { x: 5, z: 20, w: 3, d: 1 }, height: 'low' },
  ],
  lamps: Array.from({ length: 12 }, (_, i) =>
    lampAt(`l${i}`, 4 + (i % 4) * 10.5, 5 + Math.floor(i / 4) * 10, `g${i % 10}`),
  ),
  spawns: Array.from({ length: 10 }, (_, i) => {
    const x = 5 + (i % 5) * 8;
    const z = i < 5 ? 8 : 24;
    return {
      ...guardAt(`g${i}`, x, z, SOUTH, i % 4 === 3 ? 'arbaletci' : 'bekci'),
      patrol: [{ pos: { x, z }, waitMs: 500 }, { pos: { x: x + 3, z: z - 5 }, waitMs: 500 }],
    };
  }),
});

/** A scripted run: wander the level, snuff lamps, make noise, so every system has work. */
function play(seconds: number, seed: number) {
  const fixture = setup(big, undefined, seed);
  const { world, step } = fixture;
  for (let t = 0; t < seconds * TICK_RATE; t++) {
    const angle = t / 150;
    if (t % 240 === 60) snuff(world, `l${(t / 240) | 0}`);
    if (t % 400 === 100) world.makeNoise({ x: 20, z: 5 }, 12, PLAYER_ID, 'arrow');
    world.player.hp = world.player.maxHp;
    step({ move: { x: Math.abs(Math.cos(angle)), z: Math.abs(Math.sin(angle)) }, sneak: t % 900 > 450 });
  }
  return fixture;
}

describe('simulation with AI', () => {
  it('is deterministic', () => {
    const a = play(15, 7).sim.stateHash();
    expect(play(15, 7).sim.stateHash()).toBe(a);
  });

  it('steps 10 actors on a 40×30 m level within 2 ms on average', () => {
    const { sim, world } = setup(big);
    const command = { move: { x: 1, z: 0.4 }, aim: { x: 20, z: 15 }, sneak: false, attack: false,
      shoot: false, absorb: false, cancel: false, dash: false, mend: false, interact: false };
    const ticks = 3600;
    let worst = 0;
    let total = 0;
    for (let t = 0; t < ticks; t++) {
      if (t % 300 === 30) snuff(world, `l${(t / 300) | 0}`);
      if (t % 600 === 0) {
        world.player.pos = { x: 5 + (t / 600) * 6, z: 9 };
        world.addLightPool({ pos: world.player.pos, radius: 2.5, intensity: 1, ttlMs: 6000, source: 'arrow' });
      }
      world.player.hp = world.player.maxHp;
      const start = performance.now();
      sim.step(command);
      const ms = performance.now() - start;
      sim.drainEvents();
      total += ms;
      if (t > 60) worst = Math.max(worst, ms);
    }
    console.log(`sim step: average ${(total / ticks).toFixed(3)} ms, worst ${worst.toFixed(2)} ms`);
    expect(total / ticks).toBeLessThan(2);
  });
});
