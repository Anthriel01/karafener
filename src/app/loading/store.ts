/**
 * The game's files, fetched in the background: how much of each has arrived, two quiet retries, and
 * the bytes kept for whoever decodes them. No DOM.
 */
export interface Store {
  /** The whole file, kept. Rejects after the last try; it may then be asked for again. */
  get(url: string): Promise<ArrayBuffer>;
  /** Fetches so that a later request finds it cached; the bytes are not kept. */
  warm(url: string): Promise<void>;
  /** Bytes of `url` that have arrived. */
  loaded(url: string): number;
  done(url: string): boolean;
  /** Gives up a file that has stopped arriving. */
  abandon(url: string): void;
}

export interface StoreOptions {
  fetcher?: typeof fetch;
  tries?: number;
  /** Wait before another try, ms. */
  pauseMs?: number;
}

export function createStore({ fetcher, tries = 3, pauseMs = 500 }: StoreOptions = {}): Store {
  const kept = new Map<string, Promise<ArrayBuffer>>();
  const pending = new Map<string, { promise: Promise<ArrayBuffer>; abort: AbortController }>();
  const arrived = new Map<string, number>();
  const finished = new Set<string>();

  async function read(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
    const response = await (fetcher ?? fetch)(url, { signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const reader = response.body?.getReader();
    if (!reader) return response.arrayBuffer();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      length += value.byteLength;
      arrived.set(url, length);
    }
    const bytes = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.byteLength;
    }
    return bytes.buffer;
  }

  async function attempts(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
    for (let attempt = 1; ; attempt++) {
      try {
        const bytes = await read(url, signal);
        arrived.set(url, bytes.byteLength);
        finished.add(url);
        return bytes;
      } catch (error) {
        if (signal.aborted || attempt >= tries) throw error;
        await new Promise((resolve) => setTimeout(resolve, pauseMs * attempt));
      }
    }
  }

  function request(url: string): Promise<ArrayBuffer> {
    let running = pending.get(url);
    if (!running) {
      const abort = new AbortController();
      const promise = attempts(url, abort.signal).finally(() => {
        if (pending.get(url)?.abort === abort) pending.delete(url);
      });
      pending.set(url, (running = { promise, abort }));
    }
    return running.promise;
  }

  return {
    get(url) {
      let bytes = kept.get(url);
      if (!bytes) {
        bytes = request(url);
        kept.set(url, bytes);
        bytes.catch(() => kept.delete(url));
      }
      return bytes;
    },
    async warm(url) {
      if (!finished.has(url)) await request(url);
    },
    loaded: (url) => arrived.get(url) ?? 0,
    done: (url) => finished.has(url),
    abandon(url) {
      const running = pending.get(url);
      if (!running) return;
      pending.delete(url);
      kept.delete(url);
      running.abort.abort();
    },
  };
}
