import type { ProgressionBalance } from '../contracts/balance';

/** XP needed to go from `level` to `level + 1`. Capped by construction, so no wall can form. */
export function xpToNext(level: number, balance: ProgressionBalance): number {
  const { minutesCap, minutesSpan, decay, xpPerMinute, roundTo } = balance.xp;
  const minutes = minutesCap - minutesSpan * decay ** (level - 1);
  return Math.round((xpPerMinute * minutes) / roundTo) * roundTo;
}
