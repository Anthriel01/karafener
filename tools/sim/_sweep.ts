import type { Career } from './career';
import type { Job } from './jobs';
import { parseOverrides } from './overrides';
import { createPool } from './pool';
import { deathRows, share, summarise } from './stats';
import type { Attempt } from './fight';
import { EXPLOITS, REFERENCES } from './style';

const n = Number(process.env.N ?? 200);
const sets = process.argv.slice(2).filter((a) => a.includes('=') || a === '-');
const pool = await createPool();
const t0 = performance.now();
for (const text of sets) {
  const set = text === '-' ? {} : parseOverrides(text);
  const line: string[] = [text];
  for (const profile of ['novice', 'average', 'expert'] as const) {
    const jobs: Job[] = Array.from({ length: n }, (_, i) => ({ kind: 'career', profile, seed: 1000 + i, set }));
    const careers = (await pool.run(jobs)) as Career[];
    const s = summarise(careers);
    if (profile === 'average') line.push('deaths ' + deathRows(careers, (set as {hp?:number}).hp ?? Number(process.env.HP ?? 2200)).map((r) => `#${r.attempt}:${(r.medianHp * 100).toFixed(0)}hp p3=${(r.phases[2] * 100).toFixed(0)}%`).join(' '));
    line.push(`${profile[0]}: 1st ${(s.firstTry * 100).toFixed(1)} med ${s.median} 3-5 ${(s.in3to5 * 100).toFixed(0)} >8 ${(s.above8 * 100).toFixed(1)} >12 ${(s.above12 * 100).toFixed(1)} len ${s.length[0].toFixed(0)}[${s.length[1].toFixed(0)}-${s.length[2].toFixed(0)}] mend ${s.mends.toFixed(1)} hr ${s.hitRate.toFixed(2)} arr ${(s.arrowShare*100).toFixed(0)} to ${(s.timeouts*100).toFixed(1)}`);
  }
  if (process.env.EX) {
    const out: string[] = [];
    for (const style of [...EXPLOITS, ...REFERENCES]) {
      const jobs: Job[] = Array.from({ length: 40 }, (_, i) => ({ kind: 'exploit', style: style.id, profile: 'average', seed: 2000 + i, attempts: 5, set }));
      const a = ((await pool.run(jobs)) as Attempt[][]).flat();
      out.push(`${style.id} ${(share(a, (x) => x.won) * 100).toFixed(1)}%/to${(share(a, (x) => x.timedOut) * 100).toFixed(0)}`);
    }
    line.push('X: ' + out.join(' | '));
  }
  console.log(line.join('\n   '));
}
console.log(((performance.now() - t0) / 1000).toFixed(1), 's');
await pool.close();
