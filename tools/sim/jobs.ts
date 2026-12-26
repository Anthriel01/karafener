/** The unit of work a worker takes; pure function of its spec, so order and thread count do not matter. */
import { career, exploit, type Career, type CareerSpec, type ExploitSpec } from './career';
import type { Attempt } from './fight';
import { minds } from './minds';
import { patched, type Overrides } from './overrides';

export type Job = (
  | ({ kind: 'career' } & CareerSpec)
  | ({ kind: 'exploit' } & ExploitSpec)
) & { boss: string; set?: Overrides };

export type JobResult = Career | Attempt[];

export function runJob(job: Job): JobResult {
  const content = patched(job.boss, job.set);
  const mind = minds.get(job.boss);
  switch (job.kind) {
    case 'career':
      return career(mind, job, content);
    case 'exploit':
      return exploit(mind, job, content);
  }
}
