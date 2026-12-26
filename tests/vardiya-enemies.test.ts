/** v1: the armoured watchman, the lantern bearer and the third step of the alarm ladder. */
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { PLAYER_ID } from '../src/sim';
import type { SimWorld } from '../src/sim/contracts/world';
import { EAST, guardAt, lampAt, level, NORTH, setup, SOUTH, WEST } from './aiFixtures';

const hit = (world: SimWorld, attackId = 'dagger-1') =>
  world.emit('request:damage', {
    sourceId: PLAYER_ID, targetId: world.actors[0]!.id, attackId, damage: 20, hitstopMs: 0, kind: 'melee',
  });

describe('zirhli', () => {
  const facing = (guardFacing: number) =>
    level({
      playerStart: { pos: { x: 12, z: 11 }, facing: NORTH },
      spawns: [guardAt('z', 12, 10, guardFacing, 'zirhli')],
    });

  it('is a slow, heavy man', () => {
    const def = content.enemies.get('zirhli');
    expect(def).toMatchObject({ hp: 140, radius: 0.55, stepHeardM: 9 });
    expect(content.attacks.get('heavy-chop')).toMatchObject({
      windupMs: 700, activeMs: 100, recoverMs: 900, damage: 40, maxRange: 2.6,
    });
  });

  it('turns a blade from the front to a spark in any light, and takes it whole from behind', () => {
    const front = setup(facing(SOUTH));
    hit(front.world);
    front.step();
    expect(front.world.actors[0]!.hp).toBe(136);
    expect(front.of('armour:deflect')).toHaveLength(1);
    expect(front.world.actors[0]!.action?.id).not.toBe('hurt');

    const back = setup(facing(NORTH));
    hit(back.world);
    back.step();
    expect(back.world.actors[0]!.hp).toBe(120);
    expect(back.of('armour:deflect')).toEqual([]);
  });

  it('turns arrows from the front too', () => {
    const sim = setup(
      level({ playerStart: { pos: { x: 4, z: 10 }, facing: EAST }, spawns: [guardAt('z', 10, 10, WEST, 'zirhli')] }),
    );
    sim.world.player.embers = 1;
    const aim = { x: 10, z: 10 };
    sim.run(1.1, { shoot: true, aim });
    sim.run(0.6, { aim });
    expect(sim.world.actors[0]!.hp).toBeCloseTo(140 - 60 * 0.2);
  });

  it('falls to a takedown only in the dark and from behind', () => {
    const strike = (guardFacing: number, lit: boolean) => {
      const sim = setup({
        ...facing(guardFacing),
        lamps: lit ? [lampAt('a', 12, 12)] : [],
      });
      sim.step({ attack: true, aim: { x: 12, z: 10 } });
      sim.run(0.2, { aim: { x: 12, z: 10 } });
      return sim.of('takedown').length;
    };
    expect(strike(NORTH, false)).toBe(1);
    expect(strike(SOUTH, false)).toBe(0);
    expect(strike(NORTH, true)).toBe(0);
  });

  it('turns no faster than 120 degrees a second when it is after you', () => {
    const sim = setup(
      level({ playerStart: { pos: { x: 12, z: 11.4 }, facing: NORTH }, spawns: [guardAt('z', 12, 10, NORTH, 'zirhli')] }),
    );
    const guard = sim.world.actors[0]!;
    hit(sim.world);
    sim.until(() => guard.awareness === 'alerted', 3);
    let fastest = 0;
    for (let i = 0; i < 60; i++) {
      const before = guard.facing;
      sim.step({ move: { x: i % 40 < 20 ? 1 : -1, z: 0 } });
      if (guard.action?.id === 'heavy-chop' && guard.action.elapsedMs === 0) continue;
      fastest = Math.max(fastest, Math.abs(Math.atan2(Math.sin(guard.facing - before), Math.cos(guard.facing - before))));
    }
    expect(fastest).toBeLessThanOrEqual((120 * Math.PI) / 180 / 60 + 1e-6);
  });
});

describe('fenerci', () => {
  const beside = level({
    playerStart: { pos: { x: 7, z: 10 }, facing: EAST },
    lamps: [lampAt('a', 19, 10)],
    spawns: [guardAt('f', 10, 10, EAST, 'fenerci')],
  });

  it('carries 3.7 m of light with him', () => {
    const sim = setup(beside);
    const [pool] = sim.world.lightPools;
    expect(pool).toMatchObject({ source: 'handlamp', radius: 3.7 });
    expect(sim.world.actors[0]!.band).toBe(2);
    expect(content.enemies.get('fenerci')).toMatchObject({ hp: 50 });
    expect(content.attacks.get(content.enemies.get('fenerci').attacks[0]!).damage).toBe(15);
    sim.world.actors[0]!.pos = { x: 12, z: 14 };
    sim.run(0.2);
    expect(sim.world.lightPools[0]!.pos.z).toBeCloseTo(14, 0);
  });

  it('gives an ember when swallowed, flinches, and runs to a burning lamp to light up again', () => {
    const sim = setup(beside);
    const bearer = sim.world.actors[0]!;
    const aim = { x: 10, z: 10 };
    sim.step({ absorb: true, aim });
    sim.step({ aim });
    expect(sim.world.player.embers).toBe(1);
    expect(sim.world.lightPools).toHaveLength(0);
    sim.run(0.5);
    expect(of(sim, 'handlamp:out')).toHaveLength(1);
    expect(bearer.action?.id).toBe('stagger');
    expect(bearer.pos.x).toBeCloseTo(10, 1);
    const lit = sim.until(() => sim.world.lightPools.length === 1, 12);
    expect(lit).toBeLessThan(12);
    expect(Math.hypot(bearer.pos.x - 19, bearer.pos.z - 10)).toBeLessThan(1.6);
    expect(of(sim, 'handlamp:lit')).toHaveLength(1);
  });

  it('withdraws to the door when nothing burns', () => {
    const sim = setup({ ...beside, lamps: [], exits: [{ rect: { x: 11, z: 0, w: 2, d: 1 }, to: 'end' }] });
    const aim = { x: 10, z: 10 };
    sim.step({ absorb: true, aim });
    sim.step({ aim });
    sim.run(12);
    expect(Math.hypot(sim.world.actors[0]!.pos.x - 12, sim.world.actors[0]!.pos.z - 0.5)).toBeLessThan(0.8);
    expect(sim.world.lightPools).toHaveLength(0);
  });

  it('takes his light with him when he falls', () => {
    const sim = setup(beside);
    hit(sim.world);
    sim.world.actors[0]!.hp = 1;
    hit(sim.world);
    sim.run(0.2);
    expect(sim.world.actors[0]!.alive).toBe(false);
    expect(sim.world.lightPools).toHaveLength(0);
  });
});

const of = (sim: ReturnType<typeof setup>, type: string) => sim.events.filter((e) => e.type === type);

describe('alarm ladder, third step', () => {
  const room = level({
    lamps: [lampAt('a', 4, 4), lampAt('b', 12, 4), lampAt('c', 20, 4)],
    spawns: [guardAt('g', 12, 14, SOUTH), guardAt('h', 16, 14, SOUTH)],
    exits: [{ rect: { x: 22, z: 17, w: 2, d: 3 }, to: 'end' }],
  });
  const snuff = (world: SimWorld, ids: string[]) => ids.forEach((id) => world.snuffLamp(id, PLAYER_ID));

  it('calls a lantern bearer in through a door, once a room', () => {
    const sim = setup(room);
    snuff(sim.world, ['a', 'b']);
    sim.step();
    expect(sim.world.actors).toHaveLength(2);
    snuff(sim.world, ['c']);
    sim.step();
    expect(of(sim, 'guard:summoned')).toHaveLength(1);
    const bearer = sim.world.actors[2]!;
    expect(bearer.defId).toBe('fenerci');
    expect(Math.hypot(bearer.pos.x - 23, bearer.pos.z - 18.5)).toBeLessThan(1);
    expect(sim.world.lightPools.some((p) => p.source === 'handlamp')).toBe(true);
    sim.world.relightLamp('a', null);
    snuff(sim.world, ['a']);
    sim.step();
    expect(sim.world.actors).toHaveLength(3);
  });

  it('calls nobody to a room without watchmen', () => {
    const sim = setup({ ...room, spawns: [] });
    snuff(sim.world, ['a', 'b', 'c']);
    sim.step();
    expect(sim.world.actors).toHaveLength(0);
  });
});
