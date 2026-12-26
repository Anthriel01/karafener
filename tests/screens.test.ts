/** v1: curtains and lattices stop bodies, pass light, and change what an eye can find. */
import { describe, expect, it } from 'vitest';
import { PLAYER_ID } from '../src/sim';
import type { ScreenDef } from '../src/sim/contracts/level';
import { guardAt, lampAt, level, NORTH, setup, SOUTH } from './aiFixtures';

/** A screen across the room at z = 10, the player south of it, guards north. */
const screen = (kind: ScreenDef['kind'], id = 's'): ScreenDef => ({ id, kind, rect: { x: 6, z: 9.9, w: 12, d: 0.2 } });
const room = (kind: ScreenDef['kind'], playerZ = 11, guardZ = 8, lamp: boolean | 'north' = false) =>
  level({
    screens: [screen(kind)],
    playerStart: { pos: { x: 12, z: playerZ }, facing: NORTH },
    // Beside the player, or far off to light only the guard's side.
    lamps: lamp === true ? [lampAt('a', 13.5, playerZ)] : lamp === 'north' ? [lampAt('a', 12, 4)] : [],
    spawns: [guardAt('g', 12, guardZ, SOUTH)],
  });

describe('screens', () => {
  it.each(['perde', 'kafes'] as const)('%s stops bodies and shadow steps and is walked round', (kind) => {
    const sim = setup(room(kind, 11, 3));
    sim.run(2, { move: { x: 0, z: -1 }, sneak: true });
    expect(sim.world.player.pos.z).toBeGreaterThan(10.4);
    sim.step({ dash: true, move: { x: 0, z: -1 } });
    sim.run(0.5);
    expect(sim.world.player.pos.z).toBeGreaterThan(10.4);
    const path = sim.world.services.nav.findPath({ x: 12, z: 11 }, { x: 12, z: 8 }, 0.4)!;
    expect(path.length).toBeGreaterThan(1);
    expect(sim.world.screens).toMatchObject([{ id: 's', kind, torn: false }]);
  });

  it('lets light through', () => {
    const sim = setup(room('perde', 11, 3, 'north'));
    sim.step();
    expect(sim.world.light.bandAt({ x: 12, z: 4 })).toBe(2);
    const near = setup({ ...room('perde'), lamps: [lampAt('a', 12, 11)] });
    expect(near.world.light.bandAt({ x: 12, z: 9 })).toBe(2);
  });

  it('a curtain shows only a lit figure on the far side, as a shadow', () => {
    const lit = setup(room('perde', 11, 8, true));
    lit.run(0.3);
    expect(lit.world.actors[0]!.suspicion).toBeGreaterThan(0);
    expect(lit.world.detection?.cause).toBe('shadow');

    // The guard in the light and close, the player in the dark: nothing, not even by closeness.
    const dark = setup(room('perde', 10.5, 9.3));
    dark.run(2);
    expect(dark.world.actors[0]!.suspicion).toBe(0);
  });

  it('is blinded by swallowing the light', () => {
    const sim = setup(room('perde', 11, 8, true));
    sim.world.snuffLamp('a', PLAYER_ID);
    sim.run(1);
    expect(sim.world.actors[0]!.suspicion).toBe(0);
  });

  it('a lattice lets sight pass only within 3 m', () => {
    const near = setup(room('kafes', 10.6, 8.2, true));
    near.run(0.3);
    expect(near.world.actors[0]!.suspicion).toBeGreaterThan(0);
    const far = setup(room('kafes', 11.5, 7.5, true));
    far.run(2);
    expect(far.world.actors[0]!.suspicion).toBe(0);
  });

  it('one dagger stroke tears a curtain open, with a noise, for body, eye and route', () => {
    const sim = setup(room('perde', 10.5, 3));
    sim.step({ attack: true, aim: { x: 12, z: 8 } });
    sim.run(0.5, { aim: { x: 12, z: 8 } });
    expect(sim.world.screens[0]!.torn).toBe(true);
    expect(sim.of('screen:torn')).toMatchObject([{ screenId: 's' }]);
    expect(sim.of('noise').filter((e) => e.kind === 'combat')).toMatchObject([{ radius: 4 }]);
    expect(sim.world.services.nav.findPath({ x: 12, z: 11 }, { x: 12, z: 8 }, 0.4)).toHaveLength(1);
    sim.run(1, { move: { x: 0, z: -1 } });
    expect(sim.world.player.pos.z).toBeLessThan(9);
  });

  it('a lattice does not tear', () => {
    const sim = setup(room('kafes', 10.5, 3));
    sim.step({ attack: true, aim: { x: 12, z: 8 } });
    sim.run(0.5, { aim: { x: 12, z: 8 } });
    expect(sim.world.screens[0]!.torn).toBe(false);
  });

  it.each(['perde', 'kafes'] as const)('no takedown and no blade through a %s', (kind) => {
    const sim = setup({ ...room(kind, 10.4, 9.5), spawns: [guardAt('g', 12, 9.45, NORTH)] });
    sim.step({ attack: true, aim: { x: 12, z: 9 } });
    sim.run(0.5, { aim: { x: 12, z: 9 } });
    expect(sim.of('takedown')).toEqual([]);
    expect(sim.of('hit')).toEqual([]);
  });

  it('an alerted watchman walks round a curtain instead of striking through it', () => {
    const sim = setup(room('perde', 10.4, 9.5, true));
    const guard = sim.world.actors[0]!;
    sim.until(() => guard.awareness === 'alerted', 4);
    sim.run(2);
    expect(sim.of('attack:started')).toEqual([]);
    expect(sim.world.player.hp).toBe(sim.world.player.maxHp);
    expect(Math.abs(guard.pos.x - 12)).toBeGreaterThan(1);
  });

  it('an arrow goes through cloth without tearing it, and stops on a lattice', () => {
    for (const [kind, reaches] of [['perde', true], ['kafes', false]] as const) {
      const sim = setup(room(kind, 14, 3));
      sim.world.player.embers = 1;
      const aim = { x: 12, z: 3 };
      sim.run(1.1, { shoot: true, aim });
      sim.run(0.8, { aim });
      expect(sim.world.actors[0]!.hp < 60, kind).toBe(reaches);
      expect(sim.world.screens[0]!.torn).toBe(false);
    }
  });
});
