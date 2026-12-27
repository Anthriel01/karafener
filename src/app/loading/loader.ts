/**
 * Brings a set of files in and says how far it has got: by the bytes that arrived, never backwards,
 * and full only when the work after the download (decoding, the first compile) is done too. A lost
 * model offers another try; a lost sound does not hold anyone up. No DOM.
 */
import type { Item, Part } from './plan';
import type { Store } from './store';

export interface LoadView {
  /** 0..100. */
  percent: number;
  part: Part;
  failed: boolean;
}

export interface Job {
  items: readonly Item[];
  /** Work once the files are in; reports 0..1. */
  finish?(report: (share: number) => void): Promise<void>;
}

export interface LoaderDeps {
  store: Store;
  /** `null` takes the screen away. */
  show(view: LoadView | null, retry: () => void): void;
  now?(): number;
  /** Shorter loads than this show nothing. */
  quietMs?: number;
  /** Nothing moving for this long is a failure. */
  stallMs?: number;
  tickMs?: number;
}

/** The order the line names what is still coming. */
const PARTS: readonly Part[] = ['sounds', 'characters', 'city'];
/** Share of the bar left for the work after the download. */
const FINISH_SHARE = 0.15;

export function createLoader({ store, show, now = Date.now, quietMs = 300, stallMs = 20_000, tickMs = 100 }: LoaderDeps) {
  let busy = false;

  /** One go at the files; `true` when everything that is required arrived. */
  function fetchAll(items: readonly Item[], report: () => void): Promise<boolean> {
    return new Promise((resolve) => {
      const settled = new Map<string, boolean>();
      let seen = -1;
      let movedAt = now();
      let ended = false;
      const check = () => {
        if (ended) return;
        const bytes = items.reduce((sum, { url }) => sum + store.loaded(url), settled.size);
        if (bytes !== seen) {
          seen = bytes;
          movedAt = now();
        }
        report();
        const stalled = now() - movedAt >= stallMs;
        if (!stalled && !items.every(({ url }) => settled.has(url))) return;
        ended = true;
        clearInterval(timer);
        const complete = items.every((i) => !i.required || settled.get(i.url) === true);
        if (stalled) for (const { url } of items) if (!settled.has(url)) store.abandon(url);
        resolve(complete);
      };
      const timer = setInterval(check, tickMs);
      for (const { url } of items) {
        const mark = (ok: boolean) => () => {
          settled.set(url, ok);
          check();
        };
        void store.get(url).then(mark(true), mark(false));
      }
    });
  }

  return {
    get busy() {
      return busy;
    },
    /** Resolves once the job is done, however many tries that takes. */
    run({ items, finish }: Job): Promise<void> {
      busy = true;
      const started = now();
      const total = items.reduce((sum, i) => sum + i.weight, 0) || 1;
      let percent = 0;
      let part: Part = PARTS.find((p) => items.some((i) => i.part === p)) ?? 'city';
      let worked = 0;
      let shown = false;
      let over: () => void;
      const done = new Promise<void>((resolve) => (over = resolve));

      const report = (failed?: boolean) => {
        const got = items.reduce(
          (sum, i) => sum + (store.done(i.url) ? i.weight : Math.min(store.loaded(i.url), i.weight * 0.95)),
          0,
        );
        const share = (got / total) * (1 - FINISH_SHARE) + worked * FINISH_SHARE;
        percent = Math.max(percent, Math.min(99, Math.floor(share * 100)));
        part = PARTS.find((p) => items.some((i) => i.part === p && !store.done(i.url))) ?? 'city';
        if (!shown && !failed && now() - started < quietMs) return;
        shown = true;
        show({ percent, part, failed: failed === true }, attempt);
      };

      let trying = false;
      const attempt = () => {
        if (trying) return;
        trying = true;
        void fetchAll(items, () => report()).then(async (complete) => {
          if (!complete) {
            trying = false;
            return report(true);
          }
          const timer = setInterval(() => report(), tickMs);
          await finish?.((share) => {
            worked = Math.max(worked, share);
            report();
          });
          clearInterval(timer);
          if (shown) show({ percent: 100, part, failed: false }, attempt);
          busy = false;
          show(null, attempt);
          over();
        });
      };
      attempt();
      return done;
    },
  };
}

export type Loader = ReturnType<typeof createLoader>;
