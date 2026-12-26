/** The apprentice's hand bell (v2) and the shade that is only solid in light (v3). */
import { describe, expect, it } from 'vitest';
import { sensesKey, setAwareness } from '../src/sim/contracts/senses';
import { PLAYER_ID } from '../src/sim/contracts/types';
import type { SimWorld } from '../src/sim/contracts/world';
import { guardAt, lampAt, level, NORTH, SOUTH, setup } from './aiFixtures';

/** Sets an actor searching for a trace a few steps ahead. */
function alarm(world: SimWorld, index = 0): void {
  const actor = world.actors[index]!;
  actor.lastKnown = { x: actor.pos.x, z: actor.pos.z + 2 };
  actor.state.get(sensesKey).interest = { ...actor.lastKnown };
  actor.suspicion = 0.5;
  setAwareness(world, actor, 'searching');
}

const yard = level({
  lamps: [],
  spawns: [guardAt('c', 6, 4, SOUTH, 'cirak'), guardAt('g', 18, 4, SOUTH)],
});

const hit = (world: SimWorld, targetId: number, damage: number) =>
  world.emit('request:damage', { sourceId: PLAYER_ID, targetId, attackId: 'dagger-1', damage, hitstopMs: 0, kind: 'melee' });

describe('Çırak', () => {
  it('rings his hand bell 1.2 s after he starts searching, and fourteen metres answer', () => {
    const sim = setup(yard);
    sim.run(0.5);
    alarm(sim.world);
    sim.run(1.1);
    expect(sim.of('handbell:rung')).toHaveLength(0);
    expect(sim.world.actors[0]!.action?.id).toBe('ring');
    expect(sim.world.actors[1]!.awareness).toBe('unaware');
    sim.run(0.2);
    expect(sim.of('handbell:rung')[0]).toMatchObject({ actorId: sim.world.actors[0]!.id, radius: 14 });
    expect(sim.world.actors[1]!.awareness).toBe('searching');
  });

  it('rings once per alarm', () => {
    const sim = setup(yard);
    alarm(sim.world);
    sim.run(6);
    expect(sim.of('handbell:rung')).toHaveLength(1);
  });

  it('can be silenced: a blow starts him over, death ends it', () => {
    const sim = setup(yard);
    alarm(sim.world);
    sim.run(1);
    hit(sim.world, sim.world.actors[0]!.id, 10);
    sim.run(0.8);
    expect(sim.of('handbell:rung')).toHaveLength(0);
    hit(sim.world, sim.world.actors[0]!.id, 100);
    sim.run(3);
    expect(sim.of('handbell:rung')).toHaveLength(0);
  });
});

const stage = level({
  playerStart: { pos: { x: 12, z: 16 }, facing: NORTH },
  lamps: [lampAt('p', 12, 16.5), lampAt('g', 12, 9)],
  spawns: [guardAt('s', 12, 10, SOUTH, 'golge')],
});

describe('Gölge', () => {
  it('comes apart in the dark: no sight, no step, nothing to strike', () => {
    const sim = setup(stage);
    sim.run(0.1);
    const shade = sim.world.actors[0]!;
    expect(shade.dissolved).toBeFalsy();
    sim.world.snuffLamp('g', PLAYER_ID);
    sim.run(0.1);
    expect(shade.dissolved).toBe(true);
    expect(sim.of('shade:dissolved')).toHaveLength(1);
    const at = { ...shade.pos };
    sim.run(3);
    expect(shade.pos).toEqual(at);
    expect(shade.suspicion).toBe(0);
    expect(shade.action).toBeNull();
    hit(sim.world, shade.id, 100);
    expect(shade.alive).toBe(true);
    expect(shade.hp).toBe(shade.maxHp);
  });

  it('stands up again 0.6 s after the light returns', () => {
    const sim = setup(stage);
    sim.world.snuffLamp('g', PLAYER_ID);
    sim.run(0.5);
    const shade = sim.world.actors[0]!;
    sim.world.relightLamp('g', null);
    sim.run(0.5);
    expect(shade.dissolved).toBe(true);
    sim.run(0.2);
    expect(shade.dissolved).toBe(false);
    expect(sim.of('shade:reformed')).toHaveLength(1);
    hit(sim.world, shade.id, 100);
    expect(shade.alive).toBe(false);
  });
});
