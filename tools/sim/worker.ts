import { parentPort } from 'node:worker_threads';
import { runJob, type Job } from './jobs';

parentPort?.on('message', ({ index, job }: { index: number; job: Job }) => {
  parentPort?.postMessage({ index, result: runJob(job) });
});
