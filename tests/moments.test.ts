import { describe, expect, it } from 'vitest';
import { DEATH, deathStage } from '../src/app/deathMoment';
import { createProjector } from '../src/app/projector';
import { content } from '../src/content';
import { emptyCommand } from '../src/sim/contracts/input';
import { TICK_MS } from '../src/sim/contracts/types';
import { createProfile, offeredSeals, sealsOf } from '../src/sim/progression';
import { createTensionSystem, FALLEN_BELOW, NEAR_AT } from '../src/sim/tension';
import { createRig, guardAhead, PLAYER_START, ticks, type Rig } from './helpers/rig';

describe('death moment (DESIGN §11)', () => {
  it('follows its clock', () => {
    expect(deathStage(0)).toEqual({ simRate: DEATH.slowRate, dark: 0, word: 0, black: 0 });
    expect(deathStage(DEATH.darkFromMs).dark).toBe(0);
    expect(deathStage(DEATH.darkToMs)).toMatchObject({ simRate: 0, dark: 1 });
    expect(deathStage(DEATH.wordFromMs).word).toBe(0);
    expect(deathStage(DEATH.wordFullMs).word).toBe(1);
    expect(deathStage(DEATH.holdToMs)).toMatchObject({ word: 1, black: 0 });
    expect(deathStage(DEATH.totalMs)).toMatchObject({ word: 0, black: 1 });
  });

  it('is back in control within three seconds', () => {
    expect(DEATH.totalMs).toBeLessThanOrEqual(3000);
    expect(DEATH.skipAfterMs).toBeLessThanOrEqual(600);
  });
});

describe('seals', () => {
  const exit = { rect: { x: 9, z: 14, w: 2, d: 2 }, to: 'end' };
  const level = { spawns: [guardAhead()], exits: [exit], secrets: [{ id: 's', pos: PLAYER_START }] };
  const leave = (rig: Rig) => {
    rig.player.pos = { x: 10, z: 15 };
    rig.run(3);
    return rig.of('room:sealed')[0]!;
  };

  it('stamps a quiet, bloodless way out and keeps it', () => {
    const rig = createRig({ level });
    expect(leave(rig)).toMatchObject({ offered: ['silent', 'bloodless', 'hidden'], earned: ['silent', 'bloodless'] });
    const profile = rig.world.services.progression.snapshotProfile(rig.world);
    expect(sealsOf(profile, 'fixture')).toEqual(['silent', 'bloodless']);
  });

  it('judges each mark on its own', () => {
    const rig = createRig({ level });
    rig.press('interact');
    rig.press('attack', 40);
    expect(leave(rig)).toMatchObject({ earned: ['silent', 'hidden'] });
  });

  it('withholds the silent mark after an alarm, but never takes back one already earned', () => {
    const profile = { ...createProfile(), seals: { fixture: ['silent' as const] } };
    const rig = createRig({ level, profile });
    rig.world.emit('awareness:changed', { actorId: rig.actor().id, from: 'startled', to: 'alerted' });
    expect(leave(rig)).toMatchObject({ earned: ['bloodless'], newly: ['bloodless'] });
    expect(sealsOf(rig.world.services.progression.snapshotProfile(rig.world), 'fixture')).toEqual(['silent', 'bloodless']);
  });

  it('offers only what a room can hand out', () => {
    const isBoss = (id: string) => content.bosses.has(id);
    expect(offeredSeals(content.levels.get('yaghane'), isBoss)).toEqual(['hidden']);
    for (const id of ['gumruk-sokak', 'gumruk-avlu', 'gumruk-esik']) {
      expect(offeredSeals(content.levels.get(id), isBoss)).toEqual(['silent', 'bloodless', 'hidden']);
    }
  });
});

describe('boss notch', () => {
  const level = { spawns: [guardAhead(12, 'b', 'kandilci')] };
  const fallWithBossAt = (fraction: number, profile = createProfile()) => {
    const rig = createRig({ level, profile });
    rig.actor().hp = rig.actor().maxHp * fraction;
    rig.world.emit('request:damage', {
      sourceId: 99,
      targetId: rig.player.id,
      attackId: 'guard-strike',
      damage: 999,
      hitstopMs: 0,
      kind: 'hazard',
    });
    rig.step();
    return rig.world.services.progression.snapshotProfile(rig.world);
  };

  it('keeps the best try and ignores an untouched boss', () => {
    expect(fallWithBossAt(1).bossBest).toEqual({});
    const first = fallWithBossAt(0.25);
    expect(first.bossBest['fixture']).toBeCloseTo(0.25);
    expect(fallWithBossAt(0.6, first).bossBest['fixture']).toBeCloseTo(0.25);
  });

  it('is gone after the victory', () => {
    const rig = createRig({ level, profile: fallWithBossAt(0.25) });
    rig.actor().hp = 1;
    rig.actor().phase = 2;
    rig.world.emit('request:damage', {
      sourceId: rig.player.id,
      targetId: rig.actor().id,
      attackId: 'dagger-1',
      damage: 12,
      hitstopMs: 0,
      kind: 'melee',
    });
    expect(rig.world.services.progression.snapshotProfile(rig.world).bossBest).toEqual({});
  });
});

describe('near escapes', () => {
  function watch() {
    const rig = createRig({ level: { spawns: [guardAhead(8)] } });
    const system = createTensionSystem();
    const seen: number[] = [];
    return (suspicion: number, awareness: 'suspicious' | 'alerted' = 'suspicious', after = 1) => {
      rig.world.tick += after;
      Object.assign(rig.actor(), { suspicion, awareness });
      system.update(rig.world, emptyCommand(), TICK_MS);
      for (const e of rig.world.events.drain()) if (e.type === 'suspicion:near-miss') seen.push(e.peak);
      return seen;
    };
  }

  it('speaks up once suspicion has climbed close and fallen back', () => {
    const at = watch();
    at(NEAR_AT);
    at(0.95);
    expect(at(FALLEN_BELOW)).toEqual([]);
    expect(at(FALLEN_BELOW - 0.01)).toEqual([0.95]);
    expect(at(0.1)).toEqual([0.95]);
  });

  it('says nothing for a small scare or an alarm', () => {
    const at = watch();
    at(NEAR_AT - 0.01);
    expect(at(0.2)).toEqual([]);
    at(0.9);
    at(1, 'alerted');
    expect(at(0.2)).toEqual([]);
  });

  it('does not repeat itself for the same watchman too soon', () => {
    const at = watch();
    at(0.9);
    at(0.2);
    at(0.9);
    expect(at(0.2)).toHaveLength(1);
    at(0.9, 'suspicious', ticks(7000));
    expect(at(0.2)).toHaveLength(2);
  });
});

describe('words over heads', () => {
  it('places a ground point and a height above it on screen', () => {
    // A camera looking straight along +z, 100 px per metre of ground, the page centre at the origin.
    const project = createProjector((x, y) => ({ x: (x - 400) / 100, z: (y - 300) / 100 }), 800, 600, 35);
    expect(project({ x: 0, z: 0 }, 0)).toEqual({ x: 400, y: 300 });
    expect(project({ x: 1, z: 1 }, 0)).toEqual({ x: 500, y: 400 });
    expect(project({ x: 0, z: 0 }, 2)!.y).toBeLessThan(300);
  });
});
