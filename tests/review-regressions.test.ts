/**
 * Regressions for the independent review (docs/reviews/carbon-v0-sim.md). The ids match the report;
 * findings 01, 04, 05, 10 and 13 are covered elsewhere.
 */
import { describe, expect, it } from 'vitest';
import { roomSeed } from '../src/app/seed';
import { loadSave, readSave, SAVE_KEY } from '../src/app/save';
import { createTelemetry, TELEMETRY_KEY } from '../src/app/telemetry';
import { fireLevel } from '../src/audio/spatial';
import { content } from '../src/content';
import { createInput } from '../src/input';
import { combatKey } from '../src/sim/combat/state';
import { sensesKey } from '../src/sim/contracts/senses';
import { emptyCommand } from '../src/sim/contracts/input';
import { PLAYER_ID, TICK_MS, TICK_RATE } from '../src/sim/contracts/types';
import type { SimWorld } from '../src/sim/contracts/world';
import { createProfile } from '../src/sim/progression';
import { createSimulation } from '../src/sim';
import { EAST, guardAt, lampAt, level as aiLevel, setup, SOUTH, WEST } from './aiFixtures';
import { makeGame, memory } from './helpers/game';
import { fixtureLevel, guardAhead } from './helpers/rig';

const saveText = (profile: unknown, run: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 2, settings: {}, run: { levelId: 'gumruk-sokak', profile, stats: {}, ...run } });

describe('CARBON-02: a corrupted save never stops the game', () => {
  const badTelemetry = JSON.stringify({ version: 1, bosses: 1, levels: 1, deaths: [], attacks: 1 });

  it('starts and runs a frame with a broken echo entry and primitive telemetry', () => {
    const save = saveText({ ...createProfile(), echoes: [{ id: 'e1', levelId: 'gumruk-sokak' }, null] });
    const stored = { [SAVE_KEY]: save, [TELEMETRY_KEY]: badTelemetry };
    const { game } = makeGame(stored);
    game.onContinue();
    expect(() => game.frame(TICK_MS * 2)).not.toThrow();
    const telemetry = createTelemetry(memory({ [TELEMETRY_KEY]: badTelemetry }).storage);
    const sim = createSimulation({ level: content.levels.get('gumruk-sokak'), seed: 1, profile: createProfile(), content });
    expect(() => telemetry.tick(16.67, sim.view)).not.toThrow();
  });

  it('keeps the good parts and repairs only the broken ones', () => {
    const broken = {
      ...createProfile(),
      level: -10,
      xp: 1e12,
      deaths: 'many',
      upgrades: ['uzun-kol', 7, null],
      claimedXp: 'no',
      secrets: ['secret:gumruk-sokak:a'],
      checkpoint: { levelId: 3 },
      echoes: [{ id: 'e', levelId: 'x', pos: { x: 1, z: 2 }, embers: 1, mendCharges: 0 }, { id: 'f' }],
      seals: { 'gumruk-sokak': ['silent', 'nonsense'], other: 4 },
      bossBest: { yaghane: 9, x: 'y' },
      pendingUpgradeChoices: {},
    };
    const run = readSave(saveText(broken, { stats: { deaths: 3 }, met: ['kandilci', 2] }))?.run;
    expect(run?.profile).toEqual({
      ...createProfile(),
      level: 1,
      xp: 1e6,
      upgrades: ['uzun-kol'],
      secrets: ['secret:gumruk-sokak:a'],
      echoes: [{ id: 'e', levelId: 'x', pos: { x: 1, z: 2 }, embers: 1, mendCharges: 0 }],
      seals: { 'gumruk-sokak': ['silent'] },
      bossBest: { yaghane: 1 },
    });
    expect(run?.stats.deaths).toBe(3);
    expect(run?.met).toEqual(['kandilci']);
  });

  it('drops the run only when there is no profile to repair, and keeps the settings', () => {
    for (const profile of [undefined, null, 7, 'x', []]) {
      const data = readSave(JSON.stringify({ version: 2, settings: { music: 0.25 }, run: { levelId: 'test-yard', profile } }));
      expect(data?.run).toBeNull();
      expect(data?.settings.music).toBe(0.25);
    }
  });

  it('never loops away on a huge level or XP total', () => {
    const { storage } = memory({ [SAVE_KEY]: saveText({ ...createProfile(), level: 1e9, xp: 1e300 }) });
    const profile = loadSave(storage).run!.profile;
    const started = performance.now();
    const sim = createSimulation({ level: content.levels.get('gumruk-sokak'), seed: 1, profile, content });
    (sim.view as SimWorld).player.pos = { x: 6, z: 0.5 };
    sim.step(emptyCommand());
    expect(performance.now() - started).toBeLessThan(1000);
    expect(Number.isFinite(sim.view.player.xp)).toBe(true);
  });
});

describe('CARBON-03: leaving on the upgrade screen does not lose the run', () => {
  it('writes the destination room with its checkpoint, and offers the same cards again', () => {
    const { game, map } = makeGame({ [SAVE_KEY]: saveText({ ...createProfile(), xp: 150 }) });
    game.onContinue();
    const world = game.view as SimWorld;
    world.player.pos = { x: 6, z: 0.5 };
    game.frame(TICK_MS + 0.1);
    expect(game.screen).toBe('upgrade');
    const offered = [...game.view.player.pendingUpgradeChoices];
    game.suspend();

    const run = JSON.parse(map.get(SAVE_KEY)!).run;
    expect(run.levelId).toBe('gumruk-avlu');
    expect(run.profile.checkpoint.levelId).toBe('gumruk-avlu');

    const reloaded = makeGame(Object.fromEntries(map)).game;
    reloaded.onContinue();
    expect(reloaded.view.level.id).toBe('gumruk-avlu');
    expect(reloaded.view.player.pendingUpgradeChoices).toEqual(offered);
    reloaded.frame(TICK_MS);
    expect(reloaded.screen).toBe('upgrade');
  });

  it('does not call the run completed before the ending is on screen', () => {
    const profile = { ...createProfile(), xp: 150 };
    const sim = createSimulation({ level: content.levels.get('yaghane'), seed: 1, profile, content });
    const world = sim.view as SimWorld;
    world.actors[0]!.alive = false;
    world.player.pos = { x: 10, z: 0.5 };
    sim.step(emptyCommand());
    expect(sim.drainEvents().some((e) => e.type === 'room:exit')).toBe(true);
    expect(sim.snapshotProfile().completed).toBe(false);
  });
});

describe('CARBON-06: attack turns go to guards who can see', () => {
  it('does not let blind guards at stale traces starve the two in front of the player', () => {
    const sim = setup(
      aiLevel({
        size: { w: 40, d: 30 },
        playerStart: { pos: { x: 10, z: 10 }, facing: EAST },
        lamps: [lampAt('l1', 10, 10)],
        spawns: [
          guardAt('blind1', 35, 25, SOUTH),
          guardAt('blind2', 37, 25, SOUTH),
          guardAt('close1', 11.4, 10, WEST),
          guardAt('close2', 10, 11.4, Math.PI),
        ],
      }),
    );
    const [blind1, blind2, close1, close2] = sim.world.actors;
    for (const b of [blind1!, blind2!]) {
      b.awareness = 'alerted';
      b.lastKnown = { ...b.pos };
      b.state.get(sensesKey).msSinceSeen = 0;
    }
    for (const c of [close1!, close2!]) {
      c.awareness = 'alerted';
      c.lastKnown = { ...sim.world.player.pos };
      c.state.get(sensesKey).sees = true;
    }
    for (let t = 0; t < Math.round(3.5 * TICK_RATE); t++) {
      sim.world.player.hp = sim.world.player.maxHp;
      sim.step();
    }
    expect(sim.of('attack:started').length).toBeGreaterThan(0);
  });
});

describe('CARBON-07: the state hash sees everything that steers later ticks', () => {
  const twins = () => {
    const level = fixtureLevel({ spawns: [guardAhead(1.2, 'b', 'kandilci')] });
    const make = () => createSimulation({ level, seed: 1, profile: createProfile(), content });
    return [make(), make()] as const;
  };

  it.each([
    ['armed exposure', (w: SimWorld) => void (w.actors[0]!.state.get(combatKey).exposure = { multiplier: 2, gapMs: 5000 })],
    ['invulnerability', (w: SimWorld) => void (w.player.invulnerableMs = 90)],
    ['an open card offer', (w: SimWorld) => void (w.player.pendingUpgradeChoices = ['uzun-kol'])],
    ['last known place', (w: SimWorld) => void (w.actors[0]!.lastKnown = { x: 1, z: 2 })],
    ['the startle count', (w: SimWorld) => void (w.actors[0]!.state.get(sensesKey).startles = 2)],
    ['a light value', (w: SimWorld) => void (w.light.intensity[5] = 0.5)],
  ])('%s', (_name, change) => {
    const [a, b] = twins();
    expect(a.stateHash()).toBe(b.stateHash());
    change(b.view as SimWorld);
    expect(a.stateHash()).not.toBe(b.stateHash());
  });

  it('does not change because somebody only looked', () => {
    const [a, b] = twins();
    a.step(emptyCommand());
    b.step(emptyCommand());
    b.roomSeals();
    b.snapshotProfile();
    expect(a.stateHash()).toBe(b.stateHash());
  });
});

describe('CARBON-08: cards and dice', () => {
  it('keeps an open offer across a reload whatever the dice did before it', () => {
    const profile = { ...createProfile(), xp: 150 };
    const sim = createSimulation({ level: content.levels.get('gumruk-sokak'), seed: 1, profile, content });
    const world = sim.view as SimWorld;
    world.rng.int(10);
    world.player.pos = { x: 6, z: 0.5 };
    sim.step(emptyCommand());
    const offered = [...world.player.pendingUpgradeChoices];
    expect(offered).toHaveLength(2);
    const reloaded = createSimulation({ level: world.level, seed: 99, profile: sim.snapshotProfile(), content });
    expect(reloaded.view.player.pendingUpgradeChoices).toEqual(offered);
  });

  it('gives every run, room and try its own seed, and the same one for the same three', () => {
    expect(roomSeed(7, 'gumruk-avlu', 1)).toBe(roomSeed(7, 'gumruk-avlu', 1));
    const seeds = [roomSeed(7, 'gumruk-avlu', 1), roomSeed(8, 'gumruk-avlu', 1), roomSeed(7, 'yaghane', 1), roomSeed(7, 'gumruk-avlu', 2)];
    expect(new Set(seeds).size).toBe(4);
  });

  it('stores the run seed and counts the tries of each room in the save', () => {
    let next = 40;
    const { game, map } = makeGame({}, 'test-yard', { newSeed: () => ++next });
    game.onNewGame();
    game.onSkipCinematic();
    const run = () => JSON.parse(map.get(SAVE_KEY)!).run;
    expect(run()).toMatchObject({ seed: 41, attempts: { 'test-yard': 1 } });
    game.pause();
    game.onRestartRoom();
    game.pause();
    expect(run()).toMatchObject({ seed: 41, attempts: { 'test-yard': 2 } });
    game.onQuit();
    game.onNewGame();
    expect(run()).toMatchObject({ seed: 42, attempts: { 'test-yard': 1 } });
  });
});

describe('CARBON-09: a key that is still down keeps working', () => {
  function keyboard() {
    const listeners = new Map<string, ((e: unknown) => void)[]>();
    const target = {
      addEventListener: (type: string, fn: (e: unknown) => void) => void listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    };
    const original = globalThis.window;
    Object.assign(globalThis, { window: { ...target, innerWidth: 800, innerHeight: 600 } });
    const input = createInput({
      surface: target as unknown as HTMLElement,
      screenToGround: () => ({ x: 0, z: 0 }),
      cameraYawDeg: 45,
      onPause: () => {},
      onBlur: () => {},
    });
    const key = (code: string, repeat: boolean) => {
      for (const fn of listeners.get('keydown') ?? []) {
        fn({ code, repeat, ctrlKey: false, metaKey: false, altKey: false, preventDefault: () => {} });
      }
    };
    const restore = () => {
      input.dispose();
      if (original === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.assign(globalThis, { window: original });
    };
    return { input, key, restore };
  }

  it('picks a held movement key up again from its repeats, but presses nothing new', () => {
    const { input, key, restore } = keyboard();
    try {
      input.setEnabled(true);
      key('KeyW', false);
      input.reset();
      input.setEnabled(true);
      key('KeyW', true);
      key('Space', true);
      key('KeyC', true);
      const cmd = input.sample();
      expect(Math.hypot(cmd.move.x, cmd.move.z)).toBeCloseTo(1);
      expect(cmd.dash).toBe(false);
      expect(cmd.sneak).toBe(false);
    } finally {
      restore();
    }
  });

  it('keeps toggled sneaking through a door', () => {
    const { game, log } = makeGame({}, 'test-yard');
    game.onNewGame();
    game.onSkipCinematic();
    log.length = 0;
    (game.view as SimWorld).emit('room:exit', { exitIndex: 0, to: 'test-yard' });
    game.frame(TICK_MS + 0.1);
    expect(log).toContain('renderer:reset');
    expect(log).not.toContain('input:reset');
  });
});

describe('CARBON-11: bodies stand in their light from the first tick', () => {
  it('knows the band before anything has stepped', () => {
    const level = aiLevel({
      playerStart: { pos: { x: 10, z: 10 }, facing: SOUTH },
      lamps: [lampAt('l1', 10, 10)],
      spawns: [guardAt('g', 10, 11, 0)],
    });
    const sim = createSimulation({ level, seed: 1, profile: createProfile(), content });
    expect(sim.view.player.band).toBe(2);
    expect(sim.view.actors[0]!.band).toBe(2);
  });
});

describe('CARBON-12: a watcher who becomes the lighter walks up to the lamp', () => {
  it('does not relight from the old watch post', () => {
    const sim = setup(
      aiLevel({
        playerStart: { pos: { x: 2, z: 18 }, facing: EAST },
        lamps: [lampAt('first', 6, 14, 'g1'), lampAt('target', 14, 10, 'g1')],
        spawns: [guardAt('g1', 14, 13, SOUTH), guardAt('g2', 14, 14, SOUTH)],
      }),
    );
    const [g1, g2] = sim.world.actors;
    sim.world.snuffLamp('first', PLAYER_ID);
    sim.until(() => sim.world.lamp('first')!.lit, 25);
    sim.world.snuffLamp('target', PLAYER_ID);
    sim.until(() => sim.world.lamp('target')!.lit, 25);
    g1!.alive = false;
    g1!.hp = 0;
    sim.run(46);
    sim.world.snuffLamp('target', PLAYER_ID);
    sim.until(() => g2!.action?.id === 'relight', 20);
    expect(Math.hypot(g2!.pos.x - 14, g2!.pos.z - 10)).toBeLessThanOrEqual(1.1);
  });
});

describe('CARBON-14: two levels at once', () => {
  it('does not announce the first offer again for the second level', () => {
    const profile = { ...createProfile(), level: 2, xp: 150, upgrades: ['uzun-kol'] };
    const sim = createSimulation({ level: content.levels.get('gumruk-avlu'), seed: 1, profile, content });
    (sim.view as SimWorld).player.pos = { x: 12, z: 0.5 };
    sim.step(emptyCommand());
    const ups = sim.drainEvents().filter((e) => e.type === 'level:up');
    expect(ups.length).toBeGreaterThanOrEqual(2);
    expect(ups[0]!.choices).toHaveLength(2);
    expect(ups[1]!.choices).toEqual([]);
  });
});

describe('CARBON-15: the relighting fire is heard from the nearest lamp', () => {
  it('takes the loudest one, not the first in the level', () => {
    const lamp = (x: number, z: number, relightProgress: number) => ({ pos: { x, z }, relightProgress });
    const listener = { x: 2, z: 2 };
    expect(fireLevel([lamp(30, 30, 0.5), lamp(2.5, 2, 0.5)], listener, 45)).toBe(1);
    expect(fireLevel([lamp(2.5, 2, 0)], listener, 45)).toBe(0);
  });
});
