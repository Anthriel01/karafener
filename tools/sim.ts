/**
 * Balance report: skill bots against every boss that has a mind file, exploit bots, level tempo.
 *
 *   npm run sim                      quick: 32 players per row (about a minute)
 *   npm run sim -- --full            200 players per row, 200 exploit attempts
 *   npm run sim -- --boss kandilci --players 80 --cores 6
 *   npm run sim -- --set boss.hp=1100,mend.heal=40     what-if numbers (tools/sim/overrides.ts)
 */
import { parseArgs } from 'node:util';
import { content } from '../src/content';
import type { DifficultyId } from '../src/content/modifiers';
import type { Career } from './sim/career';
import type { Attempt } from './sim/fight';
import type { Job } from './sim/jobs';
import type { ProfileId } from './sim/mind';
import type { BossMind } from './sim/mindTypes';
import { minds } from './sim/minds';
import { parseOverrides } from './sim/overrides';
import { FLOW, pacing } from './sim/pacing';
import { createPool } from './sim/pool';
import { quantile, share, summarise, type ProfileStats } from './sim/stats';

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--' && !a.endsWith('sim.ts')),
  options: {
    full: { type: 'boolean', default: false },
    boss: { type: 'string' },
    players: { type: 'string' },
    attempts: { type: 'string' },
    rows: { type: 'string', default: 'novice,average,expert,novice:fisilti' },
    set: { type: 'string', default: '' },
    cores: { type: 'string' },
  },
});

/** Exploit attempts one simulated player makes before the next takes over. */
const PER_PLAYER = 4;
const NAMES: Record<ProfileId, string> = { novice: 'acemi', average: 'ortalama', expert: 'uzman' };
const DIFFICULTY: Record<DifficultyId, string> = { fisilti: 'Fısıltı', gece: 'Gece', zemheri: 'Zemheri' };

interface Row {
  profile: ProfileId;
  difficulty: DifficultyId;
}
const label = (row: Row) => `${NAMES[row.profile]}${row.difficulty === 'gece' ? '' : ` (${DIFFICULTY[row.difficulty]})`}`;

/** No single trick may pass this share of attempts, nor beat ordinary play. */
const EXPLOIT_CAP = 0.06;

const pct = (x: number) => (x * 100).toFixed(1).padStart(5);
const mark = (ok: boolean) => (ok ? 'TAMAM ' : 'TUTMADI');

/** DESIGN §6 and §10; the novice bar moved to Fısıltı once difficulty became a choice. */
function targets(goals: BossMind['goals'], { profile, difficulty }: Row, s: ProfileStats): [string, boolean][] {
  if (profile === 'novice') {
    if (!goals?.novice) return [];
    const cap = difficulty === 'fisilti' ? 0.03 : 0.1;
    return [[`>12 deneme ≤%${cap * 100}`, s.above12 <= cap]];
  }
  if (profile !== 'average' || difficulty !== 'gece') return [];
  const [low, high] = goals?.median ?? [3, 5];
  const out: [string, boolean][] = [
    ['tekte %3-12', s.firstTry >= 0.03 && s.firstTry <= 0.12],
    [`medyan ${low}-${high}`, s.median >= low && s.median <= high],
    ['>8 deneme ≤%5', s.above8 <= 0.05],
    ['kazanılan dövüş 120-210 sn', s.length[0] >= 120 && s.length[0] <= 210],
  ];
  if (goals?.lastWick) out.push([`kayıpların ≥%${goals.lastWick * 100}i son fitilde`, s.lastWick >= goals.lastWick]);
  return out;
}

const set = parseOverrides(values.set);
const full = values.full;
const players = Number(values.players ?? (full ? 200 : 32));
const exploitAttempts = Number(values.attempts ?? (full ? 200 : 24));
const rows: Row[] = values.rows.split(',').map((text) => {
  const [profile, difficulty = 'gece'] = text.split(':');
  return { profile: profile as ProfileId, difficulty: difficulty as DifficultyId };
});
const bosses = minds
  .all()
  .filter((m) => !values.boss || m.boss === values.boss)
  .sort((a, b) => FLOW.indexOf(a.level) - FLOW.indexOf(b.level));
const started = Date.now();
const pool = await createPool(values.cores ? Number(values.cores) : undefined);

console.log('SEVİYE TEMPOSU (girişte oyuncu seviyesi: yalnız geçen / her şeyi toplayan)');
for (const row of pacing()) {
  console.log(
    `  ${row.level.padEnd(16)}${row.boss ? 'boss ' : '     '}giriş ${row.enter[0]}-${row.enter[1]}  çıkışta XP ${row.xp[0]}-${row.xp[1]}`,
  );
}

for (const mind of bosses) {
  // Quick mode gives the bosses that are not the first one a shorter look.
  const n = !full && !values.players && mind.boss !== 'kandilci' ? Math.round(players / 4) : players;
  const styles = [...mind.exploits, ...mind.references].map((s) => s.id);
  const jobs: Job[] = [];
  for (const row of rows) {
    for (let i = 0; i < n; i++) jobs.push({ boss: mind.boss, kind: 'career', ...row, seed: 1000 + i * 7919, set });
  }
  const chunks = Math.ceil(exploitAttempts / PER_PLAYER);
  for (const style of styles) {
    for (let i = 0; i < chunks; i++) {
      jobs.push({
        boss: mind.boss,
        kind: 'exploit',
        style,
        profile: 'average',
        seed: 77 + i * 104729,
        attempts: PER_PLAYER,
        set,
      });
    }
  }
  let results;
  try {
    results = await pool.run(jobs);
  } catch (error) {
    console.log(`\n${mind.boss}: ölçülemedi (${(error as Error).message})`);
    process.exitCode = 1;
    break;
  }

  const def = content.bosses.get(mind.boss);
  const lastWick = mind.lastWick ?? def.phases.length - 1;
  console.log(`\n${def.name} (${mind.level}), satır başına ${n} oyuncu, varış seviyesi ${mind.arrival}-${mind.arrival + 1}`);
  console.log('  profil           tekte% medyan  3-5%   >8%  >12%  son-fitil%  dövüş sn (med/p10/p90)  zaman aşımı%');
  const checks: [string, boolean, string][] = [];
  let k = 0;
  for (const row of rows) {
    const s = summarise(results.slice(k, (k += n)) as Career[], lastWick);
    console.log(
      `  ${label(row).padEnd(16)}${pct(s.firstTry)}  ${String(s.median).padStart(5)} ${pct(s.in3to5)} ${pct(s.above8)} ${pct(s.above12)}       ${pct(s.lastWick)}   ${s.length.map((x) => x.toFixed(0)).join('/').padStart(14)}          ${pct(s.timeouts)}`,
    );
    for (const [name, ok] of targets(mind.goals, row, s)) checks.push([name, ok, label(row)]);
  }
  for (const [name, ok, who] of checks) console.log(`  ${mark(ok)} ${who}: ${name}`);

  if (styles.length === 0) {
    console.log('  sömürü botu yok (bu zihin tek oynayış biliyor)');
    continue;
  }
  console.log(
    `  tek numaralar (çalışılmış ortalama oyuncu, ${chunks * PER_PLAYER} deneme; hedef ≤%${EXPLOIT_CAP * 100} ve dengeliden kötü):`,
  );
  const byStyle = styles.map((style) => [style, (results.slice(k, (k += chunks)) as Attempt[][]).flat()] as const);
  const balanced = byStyle.find(([style]) => style === 'balanced')?.[1] ?? [];
  const ordinary = share(balanced, (a) => a.won);
  for (const [style, attempts] of byStyle) {
    const wins = share(attempts, (a) => a.won);
    const hp = quantile(attempts.map((a) => a.bossHp), 0.5);
    const exploit = mind.exploits.some((s) => s.id === style);
    console.log(
      `    ${style.padEnd(18)}kazanma ${pct(wins)}%  boss canı med ${hp.toFixed(0).padStart(4)}  zaman aşımı ${pct(share(attempts, (a) => a.timedOut))}%  ${exploit ? mark(wins <= EXPLOIT_CAP && wins < ordinary) : '(kıyas)'}`,
    );
  }
}

await pool.close();
if (!full) console.log('\nHızlı kip: örneklem küçük, birkaç puanlık fark gürültüdür. Karar için --full.');
console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} sn`);
