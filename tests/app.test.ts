import { describe, expect, it } from 'vitest';
import { DEATH_MS, Game, type GameDeps } from '../src/app/Game';
import {
  defaultSettings,
  loadSave,
  newRunSave,
  newSave,
  readSave,
  SAVE_KEY,
  writeSave,
} from '../src/app/save';
import { createScreenMachine } from '../src/app/screenMachine';
import { createTelemetry, TELEMETRY_KEY } from '../src/app/telemetry';
import { content } from '../src/content';
import { emptyCommand } from '../src/sim/contracts/input';
import { TICK_MS } from '../src/sim/contracts/types';
import type { SimWorld } from '../src/sim/contracts/world';
import { createProfile } from '../src/sim/progression';
import type { ScreenModel } from '../src/ui';

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    storage: () => ({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    }),
  };
}

describe('save', () => {
  it('falls back to a fresh save for anything unreadable and keeps the broken text aside', () => {
    for (const bad of ['', '{', '[]', 'null', '{"version":99}', '{"version":1,"profile":{"level":"x"}}']) {
      const { map, storage } = memory({ [SAVE_KEY]: bad });
      expect(loadSave(storage)).toEqual(newSave());
      expect(map.get(`${SAVE_KEY}:bad`)).toBe(bad);
    }
    expect(
      loadSave(() => {
        throw new Error('blocked');
      }),
    ).toEqual(newSave());
  });

  it('round-trips through storage', () => {
    const { storage } = memory();
    const data = newSave();
    data.run = newRunSave('test-yard');
    data.run.profile.xp = 120;
    data.settings.music = 0.25;
    data.settings.sneakMode = 'toggle';
    writeSave(storage, data);
    expect(loadSave(storage)).toEqual(data);
  });

  it('migrates a version 1 save', () => {
    const profile = { ...createProfile(), xp: 80, checkpoint: { levelId: 'gumruk-avlu', checkpointId: 'c' } };
    const migrated = readSave(JSON.stringify({ version: 1, profile, settings: { muted: true } }));
    expect(migrated?.settings).toEqual({ ...defaultSettings(), master: 0 });
    expect(migrated?.run).toMatchObject({ levelId: 'gumruk-avlu', profile: { xp: 80 } });
    // Nothing played yet: nothing to continue.
    const untouched = readSave(JSON.stringify({ version: 1, profile: createProfile(), settings: {} }));
    expect(untouched?.run).toBeNull();
  });

  it('repairs bad fields one by one', () => {
    const run = { levelId: 'test-yard', profile: createProfile(), stats: { deaths: 3, playMs: 'long' } };
    const data = readSave(JSON.stringify({ version: 2, settings: { music: 7, sfx: 'loud', sneakMode: 1 }, run }));
    expect(data?.settings).toEqual({ ...defaultSettings(), music: 1 });
    expect(data?.run?.stats).toMatchObject({ deaths: 3, playMs: 0 });
    const broken = readSave(JSON.stringify({ version: 2, settings: {}, run: { levelId: 'x', profile: { level: 1 } } }));
    expect(broken?.run).toBeNull();
  });
});

describe('screen machine', () => {
  it('allows only listed transitions', () => {
    const entered: string[] = [];
    const screens = createScreenMachine((next) => entered.push(next));
    expect(screens.go('paused')).toBe(false);
    expect(screens.go('playing')).toBe(true);
    expect(screens.go('dead')).toBe(true);
    expect(screens.go('paused')).toBe(false);
    expect(screens.current).toBe('dead');
    expect(entered).toEqual(['playing', 'dead']);
  });

  it('returns from settings and credits to where they were opened', () => {
    const screens = createScreenMachine(() => {});
    screens.go('playing');
    screens.go('paused');
    expect(screens.go('settings')).toBe(true);
    expect(screens.go('credits')).toBe(true);
    expect(screens.go('playing')).toBe(false);
    screens.back();
    screens.back();
    expect(screens.current).toBe('paused');
    expect(screens.back()).toBe(false);
  });
});

describe('game flow', () => {
  function start(stored: Record<string, string> = {}) {
    const { map, storage } = memory(stored);
    const shown: ScreenModel[] = [];
    const rooms: string[] = [];
    const downloads: string[] = [];
    const deps: GameDeps = {
      content,
      storage,
      seed: 1,
      startLevelId: 'test-yard',
      download: (_name, text) => void downloads.push(text),
      renderer: {
        render: () => {},
        handleEvents: () => {},
        screenToGround: () => ({ x: 0, z: 0 }),
        resize: () => {},
        reset: () => {},
        dispose: () => {},
      },
      audio: {
        unlock: () => {},
        handleEvents: () => {},
        update: () => {},
        play: () => {},
        setVolumes: () => {},
        suspend: () => {},
        dispose: () => {},
      },
      ui: {
        show: (model) => void shown.push(model),
        updateHud: () => {},
        handleEvents: () => {},
        enterRoom: (name) => void rooms.push(name),
        dispose: () => {},
      },
      input: {
        sample: emptyCommand,
        setEnabled: () => {},
        setSneakToggle: () => {},
        reset: () => {},
        dispose: () => {},
      },
    };
    const game = new Game(deps);
    const world = () => game.view as SimWorld;
    const step = () => game.frame(TICK_MS + 0.1);
    return { game, world, step, shown, rooms, downloads, map };
  }

  it('offers to continue only after a game has begun', () => {
    const first = start();
    expect(first.shown.at(-1)).toEqual({ screen: 'title', canContinue: false });
    first.game.onNewGame();
    expect(first.game.screen).toBe('playing');
    const second = start(Object.fromEntries(first.map));
    expect(second.shown.at(-1)).toEqual({ screen: 'title', canContinue: true });
  });

  it('pauses, restarts the room and quits', () => {
    const { game, world, step, rooms } = start();
    game.onNewGame();
    step();
    game.onEscape();
    expect(game.screen).toBe('paused');
    const tick = world().tick;
    step();
    expect(world().tick).toBe(tick);
    game.onRestartRoom();
    expect(game.screen).toBe('playing');
    expect(world().tick).toBe(0);
    expect(rooms).toHaveLength(2);
    game.pause();
    game.onQuit();
    expect(game.screen).toBe('title');
  });

  it('names the cause of death and gives control back within two seconds', () => {
    const { game, world, step, shown, downloads } = start();
    game.onNewGame();
    world().emit('player:died', { pos: { x: 0, z: 0 }, byId: null, attackId: 'guard-strike' });
    step();
    expect(game.screen).toBe('dead');
    expect(shown.at(-1)).toMatchObject({ screen: 'dead', death: { attackId: 'guard-strike' } });
    expect(DEATH_MS).toBeLessThan(2000);
    for (let ms = 0; ms < 2000 && game.screen === 'dead'; ms += 100) game.frame(100);
    expect(game.screen).toBe('playing');
    game.onExportTelemetry();
    const record = JSON.parse(downloads[0] ?? '{}');
    expect(record.deaths).toMatchObject([{ level: 'test-yard', attackId: 'guard-strike' }]);
  });

  it('stops for a level up and resumes after the pick', () => {
    const { game, world, step, shown } = start();
    game.onNewGame();
    const card = [...content.upgrades.all()][0]!.id;
    world().player.pendingUpgradeChoices = [card];
    step();
    expect(game.screen).toBe('upgrade');
    expect(shown.at(-1)).toMatchObject({ screen: 'upgrade', cards: [{ id: card }] });
    const tick = world().tick;
    step();
    expect(world().tick).toBe(tick);
    game.onPickUpgrade(card);
    expect(game.screen).toBe('playing');
    expect(world().player.upgrades).toEqual([card]);
  });

  it('walks through an exit, and ends on "end" after pending cards', () => {
    const { game, world, step, shown, map } = start();
    game.onNewGame();
    world().emit('room:exit', { exitIndex: 0, to: 'test-yard' });
    step();
    expect(game.screen).toBe('playing');
    expect(world().tick).toBe(0);

    const card = [...content.upgrades.all()][0]!.id;
    world().emit('room:exit', { exitIndex: 0, to: 'end' });
    world().player.pendingUpgradeChoices = [card];
    step();
    expect(game.screen).toBe('upgrade');
    game.onPickUpgrade(card);
    expect(game.screen).toBe('ending');
    expect(shown.at(-1)).toMatchObject({ screen: 'ending', stats: { deaths: 0 } });
    expect(JSON.parse(map.get(SAVE_KEY)!).run.profile.completed).toBe(true);
    game.onQuit();
    expect(shown.at(-1)).toEqual({ screen: 'title', canContinue: false });
  });

  it('applies and stores settings', () => {
    const { game, map } = start();
    game.onOpenSettings();
    game.onSettings({ music: 0.3 });
    game.onEscape();
    expect(game.screen).toBe('title');
    expect(JSON.parse(map.get(SAVE_KEY)!).settings.music).toBe(0.3);
  });
});

describe('telemetry', () => {
  it('counts attacks seen and landed, and boss attempts, in this browser only', () => {
    const { map, storage } = memory({ [TELEMETRY_KEY]: 'not json' });
    const telemetry = createTelemetry(storage, () => new Date('2026-12-26T00:00:00Z'));
    const view = {
      level: { id: 'yaghane' },
      actors: [{ id: 2, defId: 'kandilci', isBoss: true }],
    } as unknown as Parameters<typeof telemetry.record>[1];
    telemetry.record(
      [
        { type: 'attack:started', tick: 1, actorId: 2, attackId: 'kandilci-sweep' },
        { type: 'hit', tick: 2, sourceId: 2, targetId: 1, attackId: 'kandilci-sweep', damage: 18, pos: { x: 0, z: 0 }, heavy: false },
      ],
      view,
    );
    telemetry.tick(500, view);
    telemetry.flush();
    expect(JSON.parse(map.get(TELEMETRY_KEY)!)).toMatchObject({
      attacks: { 'kandilci-sweep': { seen: 1, hit: 1 } },
      bosses: { kandilci: { attempts: 1, fightMs: 500 } },
      levels: { yaghane: { ms: 500 } },
    });
  });
});
