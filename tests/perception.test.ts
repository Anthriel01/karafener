import { describe, expect, it } from 'vitest';
import { PLAYER_ID, TICK_RATE } from '../src/sim';
import { dummyContent, EAST, guardAt, lampAt, level, NORTH, setup, SOUTH, WEST } from './aiFixtures';

/** Player at (10, 10); a guard `distance` metres east of them, looking west at them. */
const facingOff = (distance: number, lit: boolean, facing = WEST) =>
  level({
    playerStart: { pos: { x: 10, z: 10 }, facing: EAST },
    spawns: [guardAt('g', 10 + distance, 10, facing)],
    lamps: lit ? [lampAt('l', 10, 10)] : [],
  });

function fillSeconds(sim: ReturnType<typeof setup>): number {
  const guard = sim.world.actors[0]!;
  sim.until(() => guard.suspicion > 0, 2);
  let ticks = 1;
  while (guard.suspicion < 1 && ticks < 600) {
    sim.step();
    ticks++;
  }
  return ticks / TICK_RATE;
}

describe('perception', () => {
  it('fills the meter at 5 m in 0.6 s lit and 1.8 s in twilight', () => {
    expect(fillSeconds(setup(facingOff(5, true)))).toBeCloseTo(0.6, 2);
    const twilight = setup(facingOff(5, false));
    twilight.world.player.embers = 3; // the full lantern is the twilight source
    expect(fillSeconds(twilight)).toBeCloseTo(1.8, 2);
  });

  it('scales with distance and sneaking', () => {
    const near = fillSeconds(setup(facingOff(2.5, true)));
    const far = fillSeconds(setup(facingOff(9, true)));
    expect(near).toBeLessThan(0.5);
    expect(far).toBeGreaterThan(0.85);
    const sneaking = setup(facingOff(5, true));
    sneaking.step({ sneak: true });
    const guard = sneaking.world.actors[0]!;
    const seconds = sneaking.until(() => guard.suspicion >= 1, 3, { sneak: true });
    expect(seconds).toBeGreaterThan(0.95);
    expect(seconds).toBeLessThan(1.15);
  });

  it('senses nothing in darkness beyond 1.3 m, and touch inside it', () => {
    const far = setup(facingOff(1.6, false));
    far.run(5);
    expect(far.world.actors[0]!.suspicion).toBe(0);
    expect(far.world.actors[0]!.awareness).toBe('unaware');

    const close = setup(facingOff(1.1, false));
    expect(close.until(() => close.world.actors[0]!.awareness === 'alerted', 3)).toBeLessThan(1.6);
    expect(close.world.detection?.cause).toBe('contact');
  });

  it('lets a creeping player stand right behind a guard', () => {
    const sim = setup(facingOff(1.1, false, EAST));
    sim.run(3, { sneak: true });
    expect(sim.world.actors[0]!.suspicion).toBe(0);
  });

  it('hides a sneaking player behind low cover and everyone behind a wall', () => {
    const covered = level({
      ...facingOff(5, true),
      blockers: [{ rect: { x: 10.7, z: 9, w: 0.4, d: 2 }, height: 'low' }],
    });
    const sneaking = setup(covered);
    sneaking.run(2, { sneak: true });
    expect(sneaking.world.actors[0]!.suspicion).toBe(0);
    const standing = setup(covered);
    standing.run(1);
    expect(standing.world.actors[0]!.suspicion).toBe(1);

    const walled = setup({ ...covered, blockers: [{ rect: { x: 12, z: 8, w: 0.5, d: 4 }, height: 'high' }] });
    walled.run(2);
    expect(walled.world.actors[0]!.suspicion).toBe(0);
  });

  it('only makes an enemy suspicious from the side', () => {
    const sim = setup(facingOff(4, true, WEST + 1), dummyContent()); // ~57° off the nose
    sim.run(4);
    const guard = sim.world.actors[0]!;
    expect(guard.suspicion).toBeCloseTo(0.6);
    expect(guard.awareness).toBe('suspicious');
  });

  it('gives a startle window twice and then none', () => {
    const sim = setup(facingOff(5, true), dummyContent());
    const guard = sim.world.actors[0]!;
    const windows: number[] = [];
    for (let i = 0; i < 3; i++) {
      sim.until(() => guard.awareness === 'startled' || guard.awareness === 'alerted', 30);
      windows.push(sim.until(() => guard.awareness === 'alerted', 2));
      sim.world.player.pos = { x: 2, z: 2 };
      sim.until(() => guard.awareness === 'unaware' || guard.awareness === 'uneasy', 30);
      sim.world.player.pos = { x: 10, z: 10 };
    }
    expect(windows[0]).toBeCloseTo(0.4, 1);
    expect(windows[1]).toBeCloseTo(0.25, 1);
    expect(windows[2]).toBe(0);
  });

  it('shouts others into searching, unless struck during the startle window', () => {
    const pair = level({
      ...facingOff(5, true),
      spawns: [guardAt('g', 15, 10, WEST), guardAt('h', 15, 16, SOUTH), guardAt('far', 23, 19, SOUTH)],
    });
    const loud = setup(pair);
    const [first, second, far] = loud.world.actors as [typeof loud.world.actors[0], typeof loud.world.actors[0], typeof loud.world.actors[0]];
    loud.until(() => first!.awareness === 'alerted', 3);
    loud.step();
    expect(loud.of('alarm:shout')).toHaveLength(1);
    expect(second!.awareness).toBe('searching');
    expect(far!.awareness).toBe('unaware');

    const silenced = setup(pair);
    const guard = silenced.world.actors[0]!;
    silenced.until(() => guard.awareness === 'startled', 3);
    silenced.world.emit('hit', {
      sourceId: PLAYER_ID, targetId: guard.id, attackId: 'dagger-1', damage: 12, pos: guard.pos, heavy: false,
    });
    silenced.until(() => guard.awareness === 'alerted', 3);
    silenced.run(0.2);
    expect(silenced.of('alarm:shout')).toHaveLength(0);
    expect(silenced.world.actors[1]!.awareness).toBe('unaware');
  });

  it('hears running steps and noises but not sneaking, and remembers where', () => {
    const def = level({
      playerStart: { pos: { x: 10, z: 10 }, facing: NORTH },
      spawns: [guardAt('g', 13, 10, EAST)], // back turned
    });
    const quiet = setup(def);
    quiet.run(1.2, { move: { x: 0, z: 1 }, sneak: true });
    expect(quiet.world.actors[0]!.suspicion).toBe(0);

    const loud = setup(def);
    loud.run(0.5, { move: { x: 0, z: 1 } });
    const guard = loud.world.actors[0]!;
    expect(guard.awareness).toBe('suspicious');
    expect(guard.lastKnown!.x).toBeCloseTo(10);
    expect(loud.world.detection?.cause).toBe('sound');

    const arrow = setup(def);
    const listener = arrow.world.actors[0]!;
    arrow.world.makeNoise({ x: 17, z: 12 }, 6, PLAYER_ID, 'arrow');
    arrow.run(0.1);
    expect(listener.awareness).toBe('suspicious');
    expect(listener.lastKnown).toBeNull(); // it heard the arrow, not the player
  });
});
