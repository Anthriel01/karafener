/** v1 lantern law: before the night bell a walking man with a full lantern is just a lamplighter. */
import { describe, expect, it } from 'vitest';
import type { PlayerCommand } from '../src/sim/contracts/input';
import type { LevelDef } from '../src/sim/contracts/level';
import { guardAt, level, NORTH, setup, SOUTH } from './aiFixtures';

/** A lit player under a lamp, a watchman `gap` metres north looking straight at them. */
const street = (gap: number, curfew: LevelDef['curfew'] = { bellAtMs: 60000 }) =>
  level({
    curfew,
    playerStart: { pos: { x: 12, z: 16 }, facing: NORTH },
    lamps: [{ id: 'a', type: 'street-lamp', pos: { x: 12, z: 16.5 } }],
    spawns: [guardAt('g', 12, 16 - gap, SOUTH)],
  });

function walk(gap: number, patch: Partial<PlayerCommand> = {}, embers = 3, curfew?: LevelDef['curfew']) {
  const sim = setup(street(gap, curfew));
  sim.world.player.embers = embers;
  sim.run(0.5, patch);
  return { sim, suspicion: sim.world.actors[0]!.suspicion, curfew: sim.world.curfew };
}

describe('lantern law', () => {
  it('lets a walking full lantern pass beyond 6 m', () => {
    const passing = walk(8);
    expect(passing.suspicion).toBe(0);
    expect(passing.curfew).toMatchObject({ bellAtMs: 60000, rung: false, passing: true });
  });

  it.each([
    ['closer than 6 m', () => walk(5)],
    ['with fewer than 3 embers', () => walk(8, {}, 2)],
    ['running', () => walk(8, { move: { x: 1, z: 0 } })],
    ['with no curfew in the room', () => walk(8, {}, 3, undefined)],
    ['after the bell', () => walk(8, {}, 3, { bellAtMs: 0 })],
  ] as const)('does not hold %s', (name, play) => {
    const result = name === 'with no curfew in the room' ? walkWithout() : play();
    expect(result.suspicion).toBeGreaterThan(0);
  });

  function walkWithout() {
    const sim = setup({ ...street(8), curfew: undefined });
    sim.world.player.embers = 3;
    sim.run(0.5);
    expect(sim.world.curfew).toBeNull();
    return { suspicion: sim.world.actors[0]!.suspicion };
  }

  it('is lost for 3 s by striking', () => {
    const sim = setup(street(8));
    sim.world.player.embers = 3;
    sim.step({ attack: true });
    sim.run(2.5);
    expect(sim.world.curfew!.passing).toBe(false);
    expect(sim.world.actors[0]!.suspicion).toBeGreaterThan(0);
    const calm = setup(street(8, { bellAtMs: 60000 }));
    calm.world.player.embers = 3;
    calm.step({ attack: true });
    calm.world.actors[0]!.pos = { x: 1, z: 1 };
    calm.run(3.2);
    expect(calm.world.curfew!.passing).toBe(true);
  });

  it('rings twice to warn, 20 s and 8 s before, then once for good', () => {
    const sim = setup(street(8, { bellAtMs: 25000 }));
    sim.run(26);
    expect(sim.of('curfew:bell').map((e) => [Math.round(e.tick / 60), e.final])).toEqual([
      [5, false], [17, false], [25, true],
    ]);
    expect(sim.world.curfew).toMatchObject({ rung: true, passing: false });
  });

  it('says nothing in a room where it has already rung', () => {
    const sim = setup(street(8, { bellAtMs: 0 }));
    sim.run(1);
    expect(sim.of('curfew:bell')).toEqual([]);
    expect(sim.world.curfew!.rung).toBe(true);
  });
});
