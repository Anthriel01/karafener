import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameLoading } from '../src/app/loading';
import { createLoader, type LoadView } from '../src/app/loading/loader';
import { characterFiles, item, openingLoops, roomFiles } from '../src/app/loading/plan';
import { createStore } from '../src/app/loading/store';
import { content } from '../src/content';
import { makeGame } from './helpers/game';

/** A network with a tap on every file: chunks and the end arrive when the test says so. */
function network() {
  const open = new Map<string, { chunk(bytes: number): void; end(): void; fail(): void }>();
  const asked: string[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    asked.push(url);
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
    init?.signal?.addEventListener('abort', () => controller.error(new Error('aborted')));
    open.set(url, {
      chunk: (bytes) => controller.enqueue(new Uint8Array(bytes)),
      end: () => controller.close(),
      fail: () => controller.error(new Error('lost')),
    });
    return new Response(body, { status: 200 });
  }) as typeof fetch;
  return { fetcher, asked, file: (url: string) => open.get(url)! };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('loading', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const items = [item('audio/v/sfx.kfa', 'sounds'), item('models/characters/hero.glb', 'characters')];

  const start = (options: { finish?: boolean } = {}) => {
    const net = network();
    const store = createStore({ fetcher: net.fetcher, pauseMs: 100 });
    const views: (LoadView | null)[] = [];
    let retry = () => {};
    const loader = createLoader({ store, show: (view, again) => void (views.push(view), (retry = again)) });
    let finished = false;
    let report: (share: number) => void = () => {};
    let end = () => {};
    void loader
      .run({
        items,
        ...(options.finish
          ? {
              finish: (r: (share: number) => void) => {
                report = r;
                return new Promise<void>((resolve) => (end = resolve));
              },
            }
          : {}),
      })
      .then(() => (finished = true));
    return {
      net, views, loader,
      finished: () => finished,
      retry: () => retry(),
      report: (share: number) => report(share),
      end: () => end(),
      last: () => views.at(-1),
      percents: () => views.flatMap((v) => (v ? [v.percent] : [])),
    };
  };

  it('moves with the bytes, never backwards, and is full only after the work that follows them', async () => {
    const t = start({ finish: true });
    await pass(400);
    expect(t.last()).toMatchObject({ percent: 0, part: 'sounds', failed: false });
    t.net.file('audio/v/sfx.kfa').chunk(450_000);
    await pass(200);
    const half = t.last()!.percent;
    expect(half).toBeGreaterThan(30);
    t.net.file('audio/v/sfx.kfa').end();
    await pass(200);
    // The sounds are in: the line names what is still coming.
    expect(t.last()!.part).toBe('characters');
    t.net.file('models/characters/hero.glb').chunk(100_000);
    t.net.file('models/characters/hero.glb').end();
    await pass(200);
    expect(t.last()!.percent).toBe(85);
    t.report(0.5);
    await pass(100);
    expect(t.last()!.percent).toBeGreaterThan(90);
    t.report(0.2);
    t.end();
    await pass(100);
    expect(t.finished()).toBe(true);
    expect(t.last()).toBeNull();
    const seen = t.percents();
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(100);
  });

  it('shows nothing when everything is there at once', async () => {
    const t = start();
    await pass(0);
    for (const { url } of items) t.net.file(url).end();
    await pass(200);
    expect(t.finished()).toBe(true);
    expect(t.views.filter(Boolean)).toEqual([]);
  });

  it('goes on without a sound that cannot be had', async () => {
    const t = start();
    await pass(0);
    t.net.file('models/characters/hero.glb').end();
    for (let attempt = 0; attempt < 3; attempt++) {
      t.net.file('audio/v/sfx.kfa').fail();
      await pass(500);
    }
    expect(t.net.asked.filter((url) => url === 'audio/v/sfx.kfa')).toHaveLength(3);
    expect(t.finished()).toBe(true);
    expect(t.views.some((v) => v?.failed)).toBe(false);
  });

  it('offers another try when a model is lost twice over, and asks only for what is missing', async () => {
    const t = start();
    await pass(0);
    t.net.file('audio/v/sfx.kfa').end();
    for (let attempt = 0; attempt < 3; attempt++) {
      t.net.file('models/characters/hero.glb').fail();
      await pass(500);
    }
    expect(t.last()).toMatchObject({ failed: true });
    expect(t.finished()).toBe(false);
    expect(t.loader.busy).toBe(true);
    const before = t.net.asked.length;
    t.retry();
    await pass(0);
    expect(t.net.asked.slice(before)).toEqual(['models/characters/hero.glb']);
    t.net.file('models/characters/hero.glb').end();
    await pass(200);
    expect(t.finished()).toBe(true);
  });

  it('counts a standstill of twenty seconds as a failure', async () => {
    const t = start();
    await pass(0);
    t.net.file('audio/v/sfx.kfa').end();
    t.net.file('models/characters/hero.glb').chunk(1000);
    await pass(19_000);
    expect(t.last()!.failed).toBe(false);
    await pass(2000);
    expect(t.last()!.failed).toBe(true);
  });

  it('does not wait past a sound that has stopped arriving', async () => {
    const t = start();
    await pass(0);
    t.net.file('models/characters/hero.glb').end();
    await pass(21_000);
    expect(t.finished()).toBe(true);
  });
});

describe('what a room needs', () => {
  it('names files that exist, for every room', () => {
    for (const level of content.levels.all()) {
      for (const url of roomFiles(level)) expect(existsSync(`assets/${url}`), `${level.id}: ${url}`).toBe(true);
    }
    for (const url of characterFiles()) expect(existsSync(`assets/${url}`), url).toBe(true);
    expect(openingLoops(content.startLevelId)).toEqual(['music-calm', 'amb-harbour']);
    expect(openingLoops('tuz-rampa')).toEqual(['music-tuz', 'amb-cave']);
  });

  it('holds a door to a district until its files are in', async () => {
    const got = new Set<string>();
    const fetcher = (async (url: string) => (got.add(url), new Response(new Uint8Array(4)))) as typeof fetch;
    const shown: unknown[] = [];
    const loading = createGameLoading({
      content,
      store: createStore({ fetcher }),
      audio: {},
      ui: { loading: (view) => void shown.push(view) },
      base: './',
      build: async () => {},
    });
    expect(loading.ready('tuz-rampa')).toBe(false);
    let entered = 0;
    loading.need('tuz-rampa', () => entered++);
    loading.need('tuz-rampa', () => entered++);
    expect(loading.busy).toBe(true);
    await vi.waitFor(() => expect(entered).toBe(1));
    expect(got).toContain('./models/environment/tuzhane.glb');
    expect(loading.ready('tuz-rampa')).toBe(true);
    expect(loading.busy).toBe(false);
    loading.need('tuz-rampa', () => entered++);
    expect(entered).toBe(2);
  });
});

describe('a district that is not in yet', () => {
  /** A gate that opens when the test says so. */
  function gate(missing: string) {
    let open = () => {};
    let arrived = false;
    return {
      loading: {
        busy: false,
        ready: (id: string) => arrived || id !== missing,
        need: (_id: string, then: () => void) => void (open = then),
      },
      arrive: () => {
        arrived = true;
        open();
      },
    };
  }

  it('holds the door, then lets the player through', () => {
    const net = gate('gumruk-avlu');
    const { game } = makeGame({}, 'gumruk-sokak', { loading: net.loading });
    const session = (game as unknown as { session: { pendingExit: string | null; levelId: string } }).session;
    const leave = () => (game as unknown as { leaveRoom(): void }).leaveRoom();
    game.onNewGame();
    game.onSkipCinematic();
    session.pendingExit = 'gumruk-avlu';
    leave();
    leave();
    expect(session.levelId).toBe('gumruk-sokak');
    net.arrive();
    expect(session.levelId).toBe('gumruk-avlu');
  });

  it('does not drag back a player who gave up waiting', () => {
    const net = gate('gumruk-avlu');
    const { game } = makeGame({}, 'gumruk-sokak', { loading: net.loading });
    const session = (game as unknown as { session: { pendingExit: string | null; levelId: string } }).session;
    game.onNewGame();
    game.onSkipCinematic();
    session.pendingExit = 'gumruk-avlu';
    (game as unknown as { leaveRoom(): void }).leaveRoom();
    game.pause();
    game.onQuit();
    net.arrive();
    expect(game.screen).toBe('title');
    expect(session.levelId).toBe('gumruk-sokak');
  });
});

/** The player must never see the game's files arrive as downloads, whatever tool watches the browser. */
describe('no downloads', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path.replaceAll('\\', '/')];
    });
  const sources = [...walk('src'), 'index.html', 'vite.config.ts'].filter((f) => /\.(ts|css|html)$/.test(f));

  it('ships and asks for no file named like a sound or a film', () => {
    const media = walk('assets').filter((f) => /\.(ogg|m4a|mp3|wav|aac|webm|mp4)$/.test(f));
    expect(media).toEqual([]);
    for (const file of sources) {
      expect(readFileSync(resolve(file), 'utf8'), file).not.toMatch(/\.(ogg|m4a|mp3|wav|aac|webm|mp4)\b/);
    }
  });

  it('uses no tag or link that hands a file over, but for the saves the player asks for', () => {
    for (const file of sources) {
      const code = readFileSync(resolve(file), 'utf8');
      expect(code, file).not.toMatch(/<audio|<iframe|el\('(audio|iframe|source)'|\.src = `?audio|window\.open|target=["']_blank/);
      if (!file.endsWith('app/main.ts')) expect(code, file).not.toMatch(/\.download = |<a [^>]*download/);
    }
  });
});
