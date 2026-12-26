/** Turning attempts into the numbers DESIGN §6 talks about. */
import { MAX_ATTEMPTS, type Career } from './career';
import type { Attempt } from './fight';

export const mean = (xs: readonly number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const quantile = (xs: readonly number[], q: number): number => {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
};
export const share = <T>(xs: readonly T[], test: (x: T) => boolean): number =>
  xs.length ? xs.filter(test).length / xs.length : 0;

export interface ProfileStats {
  players: number;
  firstTry: number;
  median: number;
  in3to5: number;
  above8: number;
  above12: number;
  /** Winning fight length in seconds: median, 10th and 90th percentile. */
  length: [number, number, number];
  mends: number;
  shadows: number;
  hitRate: number;
  timeouts: number;
  /** Share of the damage the player takes, by attack. */
  damageBy: Record<string, number>;
  arrowShare: number;
}

export function summarise(careers: readonly Career[]): ProfileStats {
  const attempts: Attempt[] = careers.flatMap((c) => c.attempts);
  const wins = attempts.filter((a) => a.won);
  const needed = careers.map((c) => c.needed);
  const damage: Record<string, number> = {};
  for (const a of attempts) for (const [id, v] of Object.entries(a.damage)) damage[id] = (damage[id] ?? 0) + v;
  const total = Object.values(damage).reduce((a, b) => a + b, 0) || 1;
  const sum = (bag: Record<string, number>) => Object.values(bag).reduce((a, b) => a + b, 0);
  const lengths = wins.map((a) => a.seconds);
  const dealt = attempts.reduce((s, a) => s + a.dealt.dagger + a.dealt.arrow, 0) || 1;
  return {
    players: careers.length,
    firstTry: share(needed, (n) => n === 1),
    median: quantile(needed, 0.5),
    in3to5: share(needed, (n) => n >= 3 && n <= 5),
    above8: share(needed, (n) => n > 8),
    above12: share(needed, (n) => n > 12),
    length: [quantile(lengths, 0.5), quantile(lengths, 0.1), quantile(lengths, 0.9)],
    mends: mean(attempts.map((a) => a.mends)),
    shadows: mean(attempts.map((a) => a.echoes)),
    hitRate: attempts.reduce((s, a) => s + sum(a.hits), 0) / (attempts.reduce((s, a) => s + sum(a.thrown), 0) || 1),
    timeouts: share(attempts, (a) => a.timedOut),
    damageBy: Object.fromEntries(Object.entries(damage).map(([id, v]) => [id, v / total])),
    arrowShare: attempts.reduce((s, a) => s + a.dealt.arrow, 0) / dealt,
  };
}

/** Where the boss stood when the player fell, by attempt number (the last row pools 6 and later). */
export interface DeathRow {
  attempt: string;
  deaths: number;
  /** Median boss hp at death, as a share of its maximum. */
  medianHp: number;
  /** Share of these deaths in phase 1, 2 and 3. */
  phases: [number, number, number];
}

export function deathRows(careers: readonly Career[], bossHp: number): DeathRow[] {
  const losses = (from: number, to: number) =>
    careers.flatMap((c) => c.attempts.slice(from, to).filter((a) => !a.won));
  const row = (attempt: string, list: Attempt[]): DeathRow => ({
    attempt,
    deaths: list.length,
    medianHp: quantile(list.map((a) => a.bossHp / bossHp), 0.5),
    phases: [0, 1, 2].map((p) => share(list, (a) => a.phase === p)) as [number, number, number],
  });
  const rows = [0, 1, 2, 3, 4].map((i) => row(String(i + 1), losses(i, i + 1)));
  return [...rows, row('6+', losses(5, MAX_ATTEMPTS)), row('3+', losses(2, MAX_ATTEMPTS))];
}
