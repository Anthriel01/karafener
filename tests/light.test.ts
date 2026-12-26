import { describe, expect, it } from 'vitest';
import { PLAYER_ID } from '../src/sim';
import { lampAt, level, setup } from './aiFixtures';

const yard = level({
  blockers: [
    { rect: { x: 8, z: 2, w: 0.5, d: 6 }, height: 'high' },
    { rect: { x: 4, z: 7, w: 2, d: 0.5 }, height: 'low' },
  ],
  lamps: [lampAt('a', 5, 5), lampAt('b', 18, 14)],
});

describe('light field', () => {
  it('is blocked by high walls but not by low cover', () => {
    const { world } = setup(yard);
    expect(world.light.bandAt({ x: 7.5, z: 5 })).toBe(2);
    expect(world.light.bandAt({ x: 9, z: 5 })).toBe(0);
    expect(world.light.bandAt({ x: 5, z: 8.2 })).toBe(2); // beyond the low crate
  });

  it('lights about 4 m with a thin twilight rim', () => {
    const { world } = setup(level({ lamps: [lampAt('a', 10, 10)] }));
    const band = (d: number) => world.light.bandAt({ x: 10 + d, z: 10 });
    expect([band(0.1), band(3.7), band(4.2), band(4.7)]).toEqual([2, 2, 1, 0]);
  });

  it('changes only the snuffed lamp area and bumps the version only on change', () => {
    const { world, run } = setup(yard);
    const before = Float32Array.from(world.light.intensity);
    const version = world.light.version;
    run(0.5);
    expect(world.light.version).toBe(version);
    const footprint = new Set(world.services.light.footprint('a'));
    expect(footprint.size).toBeGreaterThan(400);

    world.snuffLamp('a', PLAYER_ID);
    run(1 / 60);
    expect(world.light.version).toBeGreaterThan(version);
    expect(world.services.light.footprint('a')).toEqual([]);
    const { width, cellSize, intensity } = world.light;
    let changed = 0;
    for (let i = 0; i < intensity.length; i++) {
      if (intensity[i] === before[i]) continue;
      changed++;
      const x = ((i % width) + 0.5) * cellSize;
      const z = (Math.floor(i / width) + 0.5) * cellSize;
      expect(Math.hypot(x - 5, z - 5)).toBeLessThan(4.81);
    }
    expect(changed).toBeGreaterThanOrEqual(footprint.size);
    expect(world.light.bandAt({ x: 5, z: 5 })).toBe(0);
    expect(world.light.bandAt({ x: 18, z: 14 })).toBe(2);

    world.relightLamp('a', null);
    run(1 / 60);
    expect(world.light.intensity).toEqual(before);
  });

  it('adds pools, follows them at 10 Hz, subtracts soot and forgets them when they expire', () => {
    const { world, run } = setup(level({ lamps: [lampAt('a', 10, 10)] }));
    const spot = { x: 3, z: 3 };
    const arrow = world.addLightPool({ pos: spot, radius: 2.5, intensity: 1, ttlMs: 2000, source: 'arrow' });
    run(1 / 60);
    expect(world.light.bandAt(spot)).toBe(2);
    arrow.pos = { x: 20, z: 3 };
    run(0.15);
    expect(world.light.bandAt(spot)).toBe(0);
    expect(world.light.bandAt({ x: 20, z: 3 })).toBe(2);

    world.addLightPool({ pos: { x: 11, z: 10 }, radius: 1.5, intensity: 1, ttlMs: 500, source: 'soot' });
    run(1 / 60);
    expect(world.light.bandAt({ x: 11, z: 10 })).toBe(0);
    run(2.2);
    expect(world.light.bandAt({ x: 11, z: 10 })).toBe(2);
    expect(world.light.bandAt({ x: 20, z: 3 })).toBe(0);
  });

  it('lets a full lantern turn darkness into twilight for the player only', () => {
    const { world, run } = setup(level());
    run(0.1);
    expect(world.player.band).toBe(0);
    world.player.embers = world.player.stats.lanternRevealThreshold;
    run(0.1);
    expect(world.player.band).toBe(1);
    expect(world.light.bandAt(world.player.pos)).toBe(0);
  });
});
