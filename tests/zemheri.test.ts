import { describe, expect, it } from 'vitest';
import { distance } from '../src/core/math';
import { content } from '../src/content';
import { createZemheriSystem } from '../src/sim/zemheri';
import { createRig, PLAYER_START, ticks, type Rig, type RigOptions } from './helpers/rig';

const z = content.balance.late.zemheri;

const cold = (options: RigOptions = {}) =>
  createRig({ ...options, level: { zemheri: true, ...options.level }, extra: [createZemheriSystem()] });

const beast = (rig: Rig) => rig.world.zemheri?.beast ?? null;

/** Stands still in the dark until it has come in. */
function summon(rig: Rig): void {
  rig.run(ticks(z.enterMs) + 2);
  expect(beast(rig)).not.toBeNull();
}

describe('long darkness', () => {
  it('fogs the breath at 25 s and lets it in at 40 s', () => {
    const rig = cold();
    rig.run(ticks(z.chillMs) - 3);
    expect(rig.of('zemheri:chill')).toHaveLength(0);
    rig.run(6);
    expect(rig.of('zemheri:chill')).toMatchObject([{ on: true }]);
    expect(rig.world.zemheri?.stage).toBe('chill');
    expect(beast(rig)).toBeNull();
    rig.run(ticks(z.enterMs - z.chillMs));
    expect(rig.of('zemheri:entered')).toHaveLength(1);
    expect(distance(beast(rig)!.pos, rig.player.pos)).toBeGreaterThanOrEqual(z.enterFarM - 0.5);
  });

  it('starts again after any light within 6 m', () => {
    const rig = cold();
    rig.run(ticks(z.chillMs) + 10);
    rig.light(2, { x: 14, z: 9.5, w: 1, d: 1 });
    rig.run(12);
    expect(rig.of('zemheri:chill').at(-1)).toMatchObject({ on: false });
    expect(rig.world.zemheri).toMatchObject({ darkMs: 0, stage: 'none' });
    rig.light(0);
    rig.run(ticks(z.enterMs) - 60);
    expect(beast(rig)).toBeNull();
  });

  it('takes a minute with the winter breath card, and never comes where the level does not ask', () => {
    const rig = cold();
    rig.player.stats.traits.push('kis-nefesi');
    rig.run(ticks(z.enterMs) + 60);
    expect(beast(rig)).toBeNull();
    rig.run(ticks(z.winterBreathMs - z.enterMs));
    expect(beast(rig)).not.toBeNull();

    const warm = createRig({ extra: [createZemheriSystem()] });
    warm.run(ticks(z.winterBreathMs) + 60);
    expect(warm.world.zemheri?.beast ?? null).toBeNull();
  });
});

describe('the karakoncolos', () => {
  it('walks past a player who does not move, and finds one who does', () => {
    const still = cold();
    summon(still);
    still.run(ticks(20_000));
    expect(still.player.hp).toBe(100);

    const rig = cold();
    summon(rig);
    // Pacing on the spot, within its hearing once it is near.
    for (let i = 0; i < 40 && rig.player.hp === 100; i++) {
      rig.run(30, { move: { x: 1, z: 0 } });
      rig.run(30, { move: { x: -1, z: 0 } });
    }
    expect(rig.player.hp).toBeLessThanOrEqual(100 - z.damage);
    expect(rig.of('zemheri:struck').length).toBeGreaterThan(0);
  });

  it('does not hear beyond 7 m', () => {
    const rig = cold();
    summon(rig);
    const it0 = rig.world.zemheri!.beast!;
    Object.assign(it0.pos, { x: PLAYER_START.x + 12, z: PLAYER_START.z });
    rig.step({ move: { x: 1, z: 0 } });
    expect(rig.world.zemheri!.beast!.hunting).toBe(false);
    Object.assign(it0.pos, { x: rig.player.pos.x + 5, z: rig.player.pos.z });
    rig.step({ move: { x: 1, z: 0 } });
    expect(rig.world.zemheri!.beast!.hunting).toBe(true);
  });

  it('cannot be hurt, and any light within 4 m drives it off and resets the count', () => {
    const rig = cold();
    summon(rig);
    expect(rig.world.actors).toHaveLength(0);
    const it0 = rig.world.zemheri!.beast!;
    Object.assign(it0.pos, { x: rig.player.pos.x + 3, z: rig.player.pos.z });
    rig.world.addLightPool({ pos: { ...it0.pos }, radius: 2.5, intensity: 1, ttlMs: 6000, source: 'arrow' });
    rig.step();
    expect(rig.of('zemheri:banished')).toHaveLength(1);
    expect(beast(rig)).toBeNull();
    expect(rig.world.zemheri).toMatchObject({ darkMs: 0, stage: 'none' });
  });

  it('is driven off by a lit lamp, not by soot', () => {
    const rig = cold({ level: { lamps: [{ id: 'l', type: 'street-lamp', pos: { x: 25, z: 10 } }] } });
    rig.world.snuffLamp('l', rig.player.id);
    summon(rig);
    const it0 = rig.world.zemheri!.beast!;
    Object.assign(it0.pos, { x: 24, z: 10 });
    rig.world.addLightPool({ pos: { ...it0.pos }, radius: 2, intensity: 1, ttlMs: 6000, source: 'soot' });
    rig.step();
    expect(beast(rig)).not.toBeNull();
    rig.world.relightLamp('l', null);
    rig.step();
    expect(beast(rig)).toBeNull();
  });

  it('is deterministic and part of the state hash', () => {
    const a = cold({ seed: 3 });
    const b = cold({ seed: 3 });
    summon(a);
    summon(b);
    a.run(300);
    b.run(300);
    expect(a.hash()).toBe(b.hash());
    (b.world.zemheri!.beast!.pos as { x: number }).x += 1;
    expect(a.hash()).not.toBe(b.hash());
  });
});
