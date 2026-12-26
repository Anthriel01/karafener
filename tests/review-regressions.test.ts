/**
 * Regressions for the independent review (docs/reviews/carbon-v0-sim.md). The ids match the report;
 * findings 01, 04, 05, 10 and 13 are covered elsewhere.
 */
import { describe, expect, it } from 'vitest';
import { loadSave, readSave, SAVE_KEY } from '../src/app/save';
import { createTelemetry, TELEMETRY_KEY } from '../src/app/telemetry';
import { content } from '../src/content';
import { emptyCommand } from '../src/sim/contracts/input';
import { TICK_MS } from '../src/sim/contracts/types';
import type { SimWorld } from '../src/sim/contracts/world';
import { createProfile } from '../src/sim/progression';
import { createSimulation } from '../src/sim';
import { makeGame, memory } from './helpers/game';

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
