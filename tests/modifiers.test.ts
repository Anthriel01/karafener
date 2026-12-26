/** Difficulty and the shift conditions, read live from the app's one object. */
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { modifiersFor } from '../src/content/modifiers';
import { createProfile, createSimulation, emptyCommand, PLAYER_ID } from '../src/sim';
import type { LevelDef } from '../src/sim/contracts/level';
import { NO_MODIFIERS, type Modifiers } from '../src/sim/contracts/modifiers';
import type { SimWorld } from '../src/sim/contracts/world';
import { guardAt, lampAt, level, NORTH, SOUTH } from './aiFixtures';

function run(def: LevelDef, modifiers: Modifiers) {
  const sim = createSimulation({ level: def, seed: 1, profile: createProfile(), content, modifiers });
  const world = sim.view as unknown as SimWorld;
  const step = (patch: Partial<ReturnType<typeof emptyCommand>> = {}, ticks = 1) => {
    for (let i = 0; i < ticks; i++) sim.step({ ...emptyCommand(), aim: { ...world.player.pos }, ...patch });
  };
  return { sim, world, step };
}

const seen = level({
  playerStart: { pos: { x: 12, z: 16 }, facing: NORTH },
  lamps: [lampAt('a', 12, 16.5)],
  spawns: [guardAt('g', 12, 11, SOUTH)],
});

const hurt = (world: SimWorld) =>
  world.emit('request:damage', {
    sourceId: world.actors[0]!.id, targetId: PLAYER_ID, attackId: 'guard-strike', damage: 20, hitstopMs: 0, kind: 'hazard',
  });

describe('difficulty', () => {
  it('scales the damage taken, and may change between two ticks', () => {
    const modifiers = modifiersFor('fisilti', []);
    const sim = run(seen, modifiers);
    hurt(sim.world);
    expect(sim.world.player.hp).toBe(86);
    Object.assign(modifiers, modifiersFor('zemheri', []));
    hurt(sim.world);
    expect(sim.world.player.hp).toBe(61);
  });

  it('scales the time it takes to be seen', () => {
    const meter = (id: 'fisilti' | 'gece' | 'zemheri') => {
      const sim = run(seen, modifiersFor(id, []));
      sim.step({}, 20);
      return sim.world.actors[0]!.suspicion;
    };
    expect(meter('fisilti')).toBeCloseTo(meter('gece') / 1.3, 1);
    expect(meter('zemheri')).toBeGreaterThan(meter('gece'));
  });
});

const keeper = level({
  lamps: [lampAt('a', 14, 6, 'k')],
  spawns: [guardAt('k', 14, 11, SOUTH)],
});

describe('shift conditions', () => {
  it('Tek Fitil: a swallowed lamp stays out and the lantern holds two', () => {
    const sim = run(keeper, modifiersFor('gece', ['tek-fitil']));
    expect(sim.world.player.emberCap).toBe(2);
    sim.world.snuffLamp('a', PLAYER_ID);
    sim.step({}, 900);
    expect(sim.world.lamp('a')!.lit).toBe(false);
    expect(sim.world.relightLamp('a', sim.world.actors[0]!.id)).toBe(false);
    sim.world.player.embers = 3;
    sim.step();
    expect(sim.world.player.embers).toBe(2);
    expect(sim.world.player.lanternExposed).toBe(false);
  });

  it('Kör Fener: the bow does nothing', () => {
    const sim = run(keeper, modifiersFor('gece', ['kor-fener']));
    sim.world.player.embers = 3;
    sim.step({ shoot: true }, 70);
    sim.step({}, 5);
    expect(sim.world.projectiles).toHaveLength(0);
    expect(sim.world.player.embers).toBe(3);
  });

  it('Uyanık Gece: every watchman starts uneasy and stays so', () => {
    const sim = run(keeper, modifiersFor('gece', ['uyanik-gece']));
    expect(sim.world.actors[0]!.awareness).toBe('uneasy');
    sim.step({}, 900);
    expect(sim.world.actors[0]!.awareness).toBe('uneasy');
  });

  it('changes nothing when nothing is chosen, and the hash tells runs apart', () => {
    const plain = run(seen, { ...NO_MODIFIERS });
    const none = createSimulation({ level: seen, seed: 1, profile: createProfile(), content });
    plain.step({}, 30);
    for (let i = 0; i < 30; i++) none.step({ ...emptyCommand(), aim: { ...plain.world.player.pos } });
    expect(plain.sim.stateHash()).toBe(none.stateHash());
    const hard = run(seen, modifiersFor('zemheri', []));
    hard.step({}, 30);
    expect(hard.sim.stateHash()).not.toBe(none.stateHash());
  });
});
