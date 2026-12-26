/** Runs jobs on worker threads. The worker is bundled by Vite first: content uses `import.meta.glob`. */
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { build } from 'vite';
import type { Job, JobResult } from './jobs';

const ROOT = resolve(import.meta.dirname, '../..');

async function bundle(): Promise<URL> {
  const outDir = resolve(ROOT, 'node_modules/.cache/karafener-sim');
  await build({
    configFile: false,
    root: ROOT,
    publicDir: false,
    logLevel: 'error',
    build: {
      ssr: resolve(ROOT, 'tools/sim/worker.ts'),
      outDir,
      emptyOutDir: true,
      minify: false,
      rollupOptions: { output: { entryFileNames: 'worker.mjs' } },
    },
  });
  return pathToFileURL(resolve(outDir, 'worker.mjs'));
}

export async function createPool(size = Math.max(1, Math.min(6, availableParallelism() - 2))) {
  const url = await bundle();
  const workers = Array.from({ length: size }, () => new Worker(url));
  return {
    /** Results come back in job order whatever the scheduling. */
    run(jobs: readonly Job[]): Promise<JobResult[]> {
      const results = new Array<JobResult>(jobs.length);
      let next = 0;
      let done = 0;
      return new Promise((finish, fail) => {
        if (jobs.length === 0) return finish(results);
        const feed = (worker: Worker) => {
          if (next < jobs.length) worker.postMessage({ index: next, job: jobs[next++] });
        };
        for (const worker of workers) {
          worker.removeAllListeners('message');
          worker.removeAllListeners('error');
          worker.on('error', fail);
          worker.on('message', ({ index, result }: { index: number; result: JobResult }) => {
            results[index] = result;
            if (++done === jobs.length) finish(results);
            else feed(worker);
          });
          feed(worker);
        }
      });
    },
    close: () => Promise.all(workers.map((w) => w.terminate())),
  };
}
