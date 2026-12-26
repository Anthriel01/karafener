import { describe, expect, it } from 'vitest';
import { createRig, guardAhead, PLAYER_START, ticks, type Rig, type RigOptions } from './helpers/rig';

const lampAt = (z: number, id = 'l1') => ({ id, type: 'street-lamp', pos: { x: PLAYER_START.x, z } });
const withLamp = (z = 13, options: RigOptions = {}) =>
  createRig({ ...options, level: { lamps: [lampAt(z)], ...options.level } });

/** Holds Q aimed at the first lamp, then releases. */
function absorb(rig: Rig): void {
  const aim = rig.world.lamps[0]!.pos;
  rig.run(3, { absorb: true, aim });
  rig.step({ aim });
}

describe('absorb', () => {
  it('previews while held and takes the lamp on release', () => {
    const rig = withLamp();
    rig.run(3, { absorb: true });
    expect(rig.world.absorbPreview).toMatchObject({
      kind: 'lamp',
      lampId: 'l1',
      inRange: true,
      hasLineOfSight: true,
      emberGain: 1,
      cells: [1, 2, 3],
      alarmStep: 1,
    });
    expect(rig.world.lamps[0]!.lit).toBe(true);
    rig.step();
    expect(rig.world.lamps[0]!.lit).toBe(false);
    expect(rig.player.embers).toBe(1);
    expect(rig.world.absorbPreview).toBeNull();
    expect(rig.player.action).toBeNull();
  });

  it('needs range and sight', () => {
    const far = withLamp(17);
    absorb(far);
    expect(far.world.lamps[0]!.lit).toBe(true);
    const walled = withLamp(13, { level: { blockers: [{ rect: { x: 8, z: 11, w: 4, d: 0.5 }, height: 'high' }] } });
    walled.run(2, { absorb: true });
    expect(walled.world.absorbPreview?.hasLineOfSight).toBe(false);
    absorb(walled);
    expect(walled.world.lamps[0]!.lit).toBe(true);
  });

  it('is cancelled by X until Q is pressed again', () => {
    const rig = withLamp();
    rig.run(3, { absorb: true });
    rig.step({ absorb: true, cancel: true });
    rig.run(3, { absorb: true });
    expect(rig.world.absorbPreview).toBeNull();
    rig.step();
    expect(rig.world.lamps[0]!.lit).toBe(true);
    absorb(rig);
    expect(rig.world.lamps[0]!.lit).toBe(false);
  });

  it('still puts the lamp out with a full lantern, but gains nothing', () => {
    const rig = withLamp();
    rig.player.embers = 3;
    absorb(rig);
    expect(rig.world.lamps[0]!.lit).toBe(false);
    expect(rig.player.embers).toBe(3);
    expect(rig.of('ability:absorbed')[0]?.emberGain).toBe(0);
  });
});

describe('shadow step', () => {
  const step = (rig: Rig) => {
    const from = rig.player.pos.z;
    rig.press('dash', 30, { move: { x: 0, z: 0 } });
    return rig.player.pos.z - from;
  };

  it('goes 3 m in light and 4.2 m from darkness, for 35 stamina', () => {
    const lit = createRig();
    lit.light(2);
    expect(step(lit)).toBeCloseTo(3, 5);
    const dark = createRig();
    expect(step(dark)).toBeCloseTo(4.2, 5);
    const rig = createRig();
    rig.press('dash');
    expect(rig.player.stamina).toBe(65);
  });

  it('is invulnerable for 250 ms', () => {
    const rig = createRig();
    rig.press('dash');
    expect(rig.player.invulnerableMs).toBe(250);
    rig.run(14);
    expect(rig.player.invulnerableMs).toBeGreaterThan(0);
    rig.run(1);
    expect(rig.player.invulnerableMs).toBeCloseTo(0, 6);
  });

  it('runs out of stamina and regains 30 a second', () => {
    const rig = createRig();
    rig.player.stamina = 20;
    rig.press('dash');
    expect(rig.of('dash')).toHaveLength(0);
    rig.run(59);
    expect(rig.player.stamina).toBeCloseTo(50, 5);
  });

  it('cuts the recovery of the first two daggers only', () => {
    const first = createRig();
    first.press('attack', 11);
    first.press('dash');
    expect(first.player.action?.id).toBe('dash');

    const windup = createRig();
    windup.press('attack', 3);
    windup.press('dash');
    expect(windup.player.action?.id).toBe('dagger-1');

    const finisher = createRig();
    finisher.press('attack', 12);
    finisher.press('attack', 14);
    finisher.press('attack', 24);
    expect(finisher.player.action).toMatchObject({ id: 'dagger-3', phase: 'recover' });
    finisher.press('dash');
    expect(finisher.player.action?.id).toBe('dagger-3');
  });

  it('is buffered for 150 ms', () => {
    const rig = createRig();
    rig.press('attack', 3);
    rig.press('dash', 12);
    expect(rig.of('dash')).toHaveLength(1);
  });
});

describe('mend', () => {
  const wounded = () => {
    const rig = createRig();
    rig.player.hp = 50;
    rig.player.embers = 2;
    return rig;
  };

  it('heals 25 for one ember and one charge after 1.2 s, lit meanwhile', () => {
    const rig = wounded();
    rig.run(10, { mend: true });
    expect(rig.player.band).toBe(2);
    rig.run(ticks(1200) - 10, { mend: true });
    expect(rig.player.hp).toBe(50);
    rig.step({ mend: true });
    expect(rig.player).toMatchObject({ hp: 75, embers: 1, mendCharges: 3 });
    // Holding on does not start a second one.
    rig.run(90, { mend: true });
    expect(rig.player.hp).toBe(75);
  });

  it('is aborted by letting go or by a hit', () => {
    const rig = wounded();
    rig.run(40, { mend: true });
    rig.step();
    rig.run(90);
    expect(rig.player).toMatchObject({ hp: 50, embers: 2, mendCharges: 4, action: null });

    const struck = createRig({ level: { spawns: [guardAhead(1.2)] } });
    struck.player.hp = 50;
    struck.player.embers = 2;
    struck.actor().awareness = 'alerted';
    struck.actor().intent.attack = 'guard-strike';
    struck.run(100, { mend: true });
    expect(struck.player).toMatchObject({ hp: 25, embers: 2 });
  });

  it('does nothing without an ember, a charge or a wound', () => {
    for (const patch of [{ embers: 0 }, { mendCharges: 0 }, { hp: 100 }]) {
      const rig = wounded();
      Object.assign(rig.player, patch);
      rig.run(100, { mend: true });
      expect(rig.of('mend:started'), JSON.stringify(patch)).toHaveLength(0);
    }
  });
});
