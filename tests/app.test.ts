import { describe, expect, it } from 'vitest';
import { DEATH } from '../src/app/deathMoment';
import { Game, type GameDeps } from '../src/app/Game';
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
import { BOSS_CARD_MS, OPENING } from '../src/content/cinematics';
import { setLocale } from '../src/content/strings';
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

  it('adds the fields an older profile lacks', () => {
    const { seals: _seals, bossBest: _best, ...old } = createProfile();
    const run = { levelId: 'test-yard', profile: { ...old, xp: 40 }, stats: {} };
    const data = readSave(JSON.stringify({ version: 2, settings: {}, run }), 'en');
    expect(data?.run?.profile).toMatchObject({ xp: 40, seals: {}, bossBest: {} });
    expect(data?.settings.language).toBe('en');
    expect(data?.usedKeys).toEqual([]);
  });

  it('repairs bad fields one by one', () => {
    const run = { levelId: 'test-yard', profile: createProfile(), stats: { deaths: 3, playMs: 'long' } };
    const data = readSave(JSON.stringify({ version: 2, settings: { music: 7, sfx: 'loud', sneakMode: 1 }, run }));
    expect(data?.settings).toEqual({ ...defaultSettings(), music: 1 });
    expect(data?.run?.stats).toMatchObject({ deaths: 3, playMs: 0 });
    // A profile with most of itself missing is filled in, not thrown away.
    const partial = readSave(JSON.stringify({ version: 2, settings: {}, run: { levelId: 'x', profile: { level: 3 } } }));
    expect(partial?.run?.profile).toEqual({ ...createProfile(), level: 3 });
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
  function start(stored: Record<string, string> = {}, startLevelId = 'test-yard') {
    const { map, storage } = memory(stored);
    const shown: ScreenModel[] = [];
    const rooms: string[] = [];
    const downloads: string[] = [];
    const sounds: string[] = [];
    const words: number[] = [];
    const fades: [number, unknown][] = [];
    const deps: GameDeps = {
      content,
      storage,
      seed: 1,
      startLevelId,
      download: (_name, text) => void downloads.push(text),
      renderer: {
        render: () => {},
        handleEvents: () => {},
        screenToGround: () => ({ x: 0, z: 0 }),
        resize: () => {},
        reset: () => {},
        dispose: () => {},
        setDeathFade: (progress, killer) => void fades.push([progress, killer]),
      },
      audio: {
        unlock: () => {},
        handleEvents: () => {},
        update: () => {},
        play: () => {},
        playAt: () => {},
        peak: (id) => void sounds.push(id),
        die: () => void sounds.push('die'),
        revive: () => void sounds.push('revive'),
        setVolumes: () => {},
        suspend: () => {},
        dispose: () => {},
      },
      ui: {
        show: (model) => void shown.push(model),
        updateHud: () => {},
        handleEvents: () => {},
        enterRoom: (name) => void rooms.push(name),
        updateDeath: (frame) => void words.push(frame.word),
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
    /** A new game, past its opening. */
    const play = () => {
      game.onNewGame();
      game.onSkipCinematic();
    };
    const world = () => game.view as SimWorld;
    const step = () => game.frame(TICK_MS + 0.1);
    return { game, play, world, step, shown, rooms, downloads, map, sounds, words, fades };
  }

  it('offers to continue only after a game has begun', () => {
    const first = start();
    expect(first.shown.at(-1)).toEqual({ screen: 'title', canContinue: false });
    first.play();
    expect(first.game.screen).toBe('playing');
    const second = start(Object.fromEntries(first.map));
    expect(second.shown.at(-1)).toEqual({ screen: 'title', canContinue: true });
  });

  const wait = (game: Game, ms: number) => {
    for (let left = ms; left > 0; left -= 100) game.frame(Math.min(100, left));
  };

  it('opens a new game with pictures that end by themselves or on a key, and never on continue', () => {
    const first = start();
    first.game.onNewGame();
    expect(first.game.screen).toBe('opening');
    wait(first.game, OPENING.totalMs - 100);
    expect(first.game.screen).toBe('opening');
    // The room waits behind the pictures.
    expect(first.world().tick).toBe(0);
    wait(first.game, 100);
    expect(first.game.screen).toBe('playing');
    expect(first.rooms).toHaveLength(1);

    const second = start(Object.fromEntries(first.map));
    second.game.onContinue();
    expect(second.game.screen).toBe('playing');
  });

  it('shows the boss once, on the first way in only', () => {
    const { game, play, world, step, shown } = start({}, 'yaghane');
    play();
    expect(game.screen).toBe('bossCard');
    expect(shown.at(-1)).toEqual({ screen: 'bossCard', id: 'kandilci', name: 'Kandilci' });
    wait(game, BOSS_CARD_MS);
    expect(game.screen).toBe('playing');
    world().emit('player:died', { pos: { x: 0, z: 0 }, byId: null, attackId: 'kandilci-sweep' });
    step();
    wait(game, DEATH.totalMs);
    expect(game.screen).toBe('playing');
  });

  it('pauses, restarts the room and quits', () => {
    const { game, play, world, step, rooms } = start();
    play();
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

  const fall = (flow: ReturnType<typeof start>) => {
    flow.play();
    flow.world().emit('player:died', { pos: { x: 0, z: 0 }, byId: null, attackId: 'guard-strike' });
    flow.step();
  };
  it('holds the death moment for its length and hands control straight back', () => {
    const flow = start();
    const { game, world, shown, downloads, sounds, words, fades, rooms } = flow;
    fall(flow);
    expect(game.screen).toBe('dead');
    // Nothing about the cause is handed to the screen.
    expect(shown.at(-1)).toEqual({ screen: 'dead' });
    wait(game, DEATH.totalMs - 200);
    expect(game.screen).toBe('dead');
    expect(Math.max(...words)).toBe(1);
    wait(game, 200);
    expect(game.screen).toBe('playing');
    expect(world().tick).toBe(0);
    expect(world().player.alive).toBe(true);
    expect(sounds).toEqual(['die', 'revive']);
    expect(fades.at(-1)).toEqual([0, null]);
    expect(Math.max(...fades.map(([progress]) => progress))).toBe(1);
    expect(rooms).toHaveLength(2);
    game.onExportTelemetry();
    const record = JSON.parse(downloads[0] ?? '{}');
    expect(record.deaths).toMatchObject([{ level: 'test-yard', attackId: 'guard-strike' }]);
  });

  it('can be skipped only once it has been felt', () => {
    const flow = start();
    fall(flow);
    wait(flow.game, DEATH.skipAfterMs - 100);
    flow.game.onSkipDeath();
    expect(flow.game.screen).toBe('dead');
    wait(flow.game, 100);
    flow.game.onSkipDeath();
    expect(flow.game.screen).toBe('playing');
  });

  it('stops for a level up and resumes after the pick', () => {
    const { game, play, world, step, shown } = start();
    play();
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

  it('takes the browser language on a first visit and keeps the chosen one', () => {
    const first = start();
    first.game.onOpenSettings();
    expect(first.shown.at(-1)).toMatchObject({ screen: 'settings', settings: { language: 'tr', barks: true } });
    first.game.onSettings({ language: 'en', barks: false });
    // The open screen is drawn again in the new language.
    expect(first.shown.filter((m) => m.screen === 'settings')).toHaveLength(2);
    expect(start(Object.fromEntries(first.map)).game.settings).toMatchObject({ language: 'en', barks: false });
    expect(loadSave(memory().storage, 'en').settings.language).toBe('en');
    setLocale('tr');
  });

  it('walks through an exit, and goes from the last door straight to the ending', () => {
    const { game, play, world, step, shown, map } = start();
    play();
    world().emit('room:exit', { exitIndex: 0, to: 'test-yard' });
    step();
    expect(game.screen).toBe('playing');
    expect(world().tick).toBe(0);

    const card = [...content.upgrades.all()][0]!.id;
    world().emit('room:exit', { exitIndex: 0, to: 'end' });
    world().player.pendingUpgradeChoices = [card];
    step();
    // A card picked now would never be used.
    expect(game.screen).toBe('ending');
    expect(shown.at(-1)).toMatchObject({ screen: 'ending', stats: { deaths: 0 } });
    expect(JSON.parse(map.get(SAVE_KEY)!).run.profile.completed).toBe(true);
    game.onQuit();
    expect(shown.at(-1)).toEqual({ screen: 'title', canContinue: false, finished: true });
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
