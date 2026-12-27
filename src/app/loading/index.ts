/**
 * What has to be in before the game can be played, and what follows while it is: the title waits for
 * its first rooms, a door to a district that is not in yet waits for it, everything else arrives in
 * the background, one file at a time.
 */
import { LOOPS, type AudioEngine, type LoopId } from '../../audio';
import { OPENING_PICTURES, SHADE_BOSSES, STILL_CARDS, ZONES } from '../../content/cinematics';
import type { ContentIndex } from '../../sim/contracts/content';
import { SEAL_IDS } from '../../sim/contracts/seals';
import { clipKind, clipUrl, type Ui } from '../../ui';
import { createLoader } from './loader';
import { characterFiles, item, openingLoops, roomFiles, type Item } from './plan';
import type { Store } from './store';

export interface RoomGate {
  readonly busy: boolean;
  /** Its models and textures are in. */
  ready(levelId: string): boolean;
  /** Runs `then` once they are, behind the lantern if that takes a while. A second call waits. */
  need(levelId: string, then: () => void): void;
}

export interface GameLoadingDeps {
  content: ContentIndex;
  store: Store;
  audio: Pick<AudioEngine, 'files' | 'prepare'>;
  ui: Pick<Ui, 'hold' | 'loading'>;
  /** The page's base path, as the renderer builds its URLs. */
  base: string;
  /** Makes the renderer; resolves once it has taken its files in. */
  build(files: readonly string[], report: (share: number) => void): Promise<void>;
  /** Lets the page breathe between background files. */
  idle?(): Promise<void>;
}

/** A sound that never arrives holds nobody longer than this. */
const SOUND_WAIT_MS = 20_000;

const breathe = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === 'undefined') setTimeout(resolve, 50);
    else requestIdleCallback(() => resolve(), { timeout: 500 });
  });

export function createGameLoading({ content, store, audio, ui, base, build, idle = breathe }: GameLoadingDeps) {
  const loader = createLoader({ store, show: (view, retry) => ui.loading?.(view, retry) });
  let waiting: Promise<void> | null = null;

  const rooms = (ids: readonly string[]): string[] => [
    ...new Set(ids.flatMap((id) => (content.levels.has(id) ? roomFiles(content.levels.get(id)) : []))),
  ];
  const city = (ids: readonly string[]): Item[] => rooms(ids).map((url) => item(base + url, 'city'));

  /** One file after another, low in the queue: what the next minutes may ask for. */
  async function followUp(): Promise<void> {
    const sounds = audio.files?.(Object.keys(LOOPS) as LoopId[]) ?? [];
    const clips = [...OPENING_PICTURES.clips, ...SHADE_BOSSES.filter((id) => !STILL_CARDS.includes(id)).map((id) => `boss-${id}`)];
    const kind = clipKind();
    const kept = [...clips.map((name) => clipUrl(name, kind)), ...sounds];
    const seen = [
      ...OPENING_PICTURES.stills,
      ...SHADE_BOSSES.map((id) => `art/motion/boss-${id}-poster.jpg`),
      ...rooms(content.levels.all().map((level) => level.id)).map((url) => base + url),
      ...Object.values(ZONES).map((zone) => zone.art),
      ...OPENING_PICTURES.later,
      ...content.upgrades.all().map(({ id }) => `art/cards/${id}.jpg`),
      ...SEAL_IDS.map((id) => `art/seals/${id}.png`),
    ];
    for (const url of [...kept, ...seen]) {
      while (waiting) await waiting;
      await idle();
      await (kept.includes(url) ? store.get(url) : store.warm(url)).catch(() => {});
    }
  }

  const gate: RoomGate = {
    get busy() {
      return waiting !== null;
    },
    ready: (levelId) => rooms([levelId]).every((url) => store.done(base + url)),
    need(levelId, then) {
      if (waiting) return;
      if (gate.ready(levelId)) return then();
      waiting = loader.run({ items: city([levelId]) }).then(() => {
        waiting = null;
        then();
      });
    },
  };

  return {
    ...gate,
    get busy() {
      return gate.busy;
    },
    /** The title: `rooms` are the ones a button on it can start, `shown` the one drawn behind it. */
    async boot(levelIds: readonly string[], shown: string): Promise<void> {
      ui.hold?.(true);
      const loops = [...new Set([...openingLoops(''), ...levelIds.flatMap(openingLoops)])];
      const characters = characterFiles().map((url) => base + url);
      const items = [
        ...(audio.files?.(loops) ?? []).map((url) => item(url, 'sounds')),
        ...characters.map((url) => item(url, 'characters')),
        ...city([...levelIds, shown]),
      ];
      waiting = loader.run({
        items,
        // Decoding and the first build go on side by side.
        async finish(report) {
          let sound = 0;
          let world = 0;
          const tell = () => report(sound * 0.4 + world * 0.6);
          const decoded = audio.prepare?.(loops, (share) => ((sound = share), tell())) ?? Promise.resolve();
          await Promise.all([
            Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, SOUND_WAIT_MS))]),
            build([...characters, ...rooms([shown]).map((url) => base + url)], (share) => ((world = share), tell())),
          ]);
        },
      });
      await waiting;
      waiting = null;
      ui.hold?.(false);
      void followUp();
    },
  };
}
