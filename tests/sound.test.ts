import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { TICK_MS } from '../src/sim/contracts/types';
import { createRig, ticks, type RigOptions } from './helpers/rig';
import { createSoundSystem } from '../src/sim/sound';
import { isMasked } from '../src/sim/contracts/sound';

const b = content.balance.late.sound;
const hammer = { id: 'h', pos: { x: 10, z: 10 }, periodMs: 3000, windowMs: 1000, radius: 5 };

/** The rig with the sound system in it, after the projectiles as in the real order. */
function rigWith(options: RigOptions = {}) {
  return createRig({ ...options, extra: [createSoundSystem()] });
}

const noise = (rig: ReturnType<typeof rigWith>, x: number, z: number, radius = 6) =>
  rig.world.makeNoise({ x, z }, radius, rig.player.id, 'arrow');

describe('what is heard', () => {
  it('passes a noise on as `sound`', () => {
    const rig = rigWith();
    rig.step();
    noise(rig, 20, 20);
    rig.step();
    expect(rig.of('sound')).toMatchObject([{ pos: { x: 20, z: 20 }, radius: 6, kind: 'arrow' }]);
  });

  it('turns running steps into sound, never sneaking ones', () => {
    const rig = rigWith();
    rig.run(60, { move: { x: 1, z: 0 } });
    expect(rig.of('sound').every((s) => s.kind === 'footstep' && s.radius === 4)).toBe(true);
    expect(rig.of('sound').length).toBeGreaterThan(2);
    rig.events.length = 0;
    rig.run(120, { move: { x: -1, z: 0 }, sneak: true });
    expect(rig.of('sound')).toHaveLength(0);
  });

  it('softens running steps with the quiet soles card', () => {
    const rig = rigWith();
    rig.player.stats.traits.push('keten-taban');
    rig.run(40, { move: { x: 1, z: 0 } });
    expect(rig.of('sound')[0]?.radius).toBeCloseTo(4 * b.quietSolesScale);
  });
});

describe('the forge hammer', () => {
  const level = { hammers: [hammer] };

  it('warns 600 ms ahead, strikes every period and covers the player inside its ring', () => {
    const rig = rigWith({ level });
    rig.run(ticks(hammer.periodMs) + 1);
    const raise = rig.of('hammer:raise')[0]!;
    const strike = rig.of('hammer:strike')[0]!;
    expect((strike.tick - raise.tick) * TICK_MS).toBeCloseTo(b.hammerRaiseMs, -2);
    expect(strike.tick).toBeGreaterThanOrEqual(ticks(hammer.periodMs) - 2);
    expect(isMasked(rig.world, { x: 12, z: 10 })).toBe(true);
    expect(isMasked(rig.world, { x: 16, z: 10 })).toBe(false);

    noise(rig, 12, 10);
    noise(rig, 16, 10);
    rig.step();
    expect(rig.of('sound').map((s) => s.pos.x)).toEqual([16]);
    expect(rig.of('sound:masked')).toHaveLength(1);

    rig.run(ticks(hammer.windowMs));
    expect(isMasked(rig.world, { x: 12, z: 10 })).toBe(false);
  });

  it('does not cover other people, or a bell', () => {
    const rig = rigWith({ level });
    rig.run(ticks(hammer.periodMs) + 1);
    rig.world.makeNoise({ x: 11, z: 10 }, 6, 99, 'combat');
    rig.world.makeNoise({ x: 11, z: 10 }, 14, rig.player.id, 'bell');
    rig.step();
    expect(rig.of('sound')).toHaveLength(2);
  });

  it('can be slowed, quickened and broken', () => {
    const rig = rigWith({ level });
    rig.step();
    rig.world.emit('request:hammer', { periodScale: 0.5 });
    rig.run(ticks(1500));
    expect(rig.of('hammer:strike')).toHaveLength(1);
    rig.world.emit('request:hammer', { broken: true });
    expect(rig.of('hammer:broken')).toHaveLength(0);
    rig.step();
    expect(rig.of('hammer:broken')).toHaveLength(1);
    rig.run(600);
    expect(rig.of('hammer:strike')).toHaveLength(1);
    expect(isMasked(rig.world, hammer.pos)).toBe(false);
  });

  it('is shown to the outer layers', () => {
    const rig = rigWith({ level });
    rig.run(ticks(1000));
    expect(rig.world.hammers[0]).toMatchObject({ id: 'h', radius: 5, masking: false, broken: false });
    expect(rig.world.hammers[0]!.msToStrike).toBeCloseTo(2000, -2);
  });
});

describe('the copper gutter', () => {
  const level = { conduits: [{ id: 'c', a: { x: 4, z: 4 }, b: { x: 24, z: 24 } }] };

  it('gives a noise at one end out of the other, in both directions', () => {
    const rig = rigWith({ level });
    noise(rig, 5, 4);
    noise(rig, 24, 25);
    rig.step();
    expect(rig.of('sound').map((s) => [s.pos.x, s.pos.z, s.via ?? null])).toEqual([
      [5, 4, null],
      [24, 24, 'c'],
      [24, 25, null],
      [4, 4, 'c'],
    ]);
  });

  it('ignores what is further than 2.5 m from both ends, and carries further with the echo card', () => {
    const rig = rigWith({ level });
    noise(rig, 10, 10);
    rig.step();
    expect(rig.of('sound')).toHaveLength(1);
    rig.player.stats.traits.push('yanki');
    noise(rig, 4, 4);
    rig.step();
    expect(rig.of('sound').at(-1)).toMatchObject({ via: 'c', radius: 9 });
  });
});

describe('bells', () => {
  const level = { bells: [{ id: 'bell', pos: { x: 10, z: 11 } }] };

  it('ring from a dagger swing and from an arrow, once each', () => {
    const rig = rigWith({ level });
    rig.press('attack', 30);
    expect(rig.of('bell:rung')).toMatchObject([{ bellId: 'bell', byId: rig.player.id }]);
    expect(rig.of('sound').filter((s) => s.kind === 'bell')).toMatchObject([{ radius: b.bellRadius }]);

    rig.events.length = 0;
    rig.player.embers = 1;
    rig.run(60, { shoot: true, aim: { x: 10, z: 20 } });
    rig.run(40);
    expect(rig.of('bell:rung')).toHaveLength(1);
  });

  it('stays dull while cracked and mends by itself', () => {
    const rig = rigWith({ level });
    rig.step();
    rig.world.emit('request:bell-crack', { bellId: 'bell', ms: 500 });
    expect(rig.world.bells[0]!.crackedMs).toBe(500);
    rig.press('attack', 20);
    expect(rig.of('bell:rung')).toHaveLength(0);
    expect(rig.of('bell:dull')).toHaveLength(1);
    rig.run(ticks(500));
    expect(rig.of('bell:mended')).toHaveLength(1);
    rig.press('attack', 20);
    expect(rig.of('bell:rung')).toHaveLength(1);
  });
});

describe('determinism', () => {
  it('hashes the hammer and the bells', () => {
    const level = { hammers: [hammer], bells: [{ id: 'bell', pos: { x: 3, z: 3 } }] };
    const a = rigWith({ level });
    const c = rigWith({ level });
    a.run(100);
    c.run(100);
    expect(a.hash()).toBe(c.hash());
    c.world.emit('request:bell-crack', { bellId: 'bell', ms: 1000 });
    expect(a.hash()).not.toBe(c.hash());
  });
});
