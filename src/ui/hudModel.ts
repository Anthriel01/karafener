/** Pure HUD calculations (no DOM), so they are unit-testable. */
import type { Awareness } from '../sim/contracts/view';

export type ThreatLevel = 'none' | 'suspicious' | 'searching' | 'alerted';

const RANK: Record<ThreatLevel, number> = { none: 0, suspicious: 1, searching: 2, alerted: 3 };

export function threatOf(awareness: Awareness): ThreatLevel {
  switch (awareness) {
    case 'alerted':
    case 'startled':
      return 'alerted';
    case 'searching':
      return 'searching';
    case 'suspicious':
      return 'suspicious';
    default:
      return 'none';
  }
}

/** The worst state among living enemies and how many are in it. */
export function threatSummary(actors: readonly { alive: boolean; awareness: Awareness }[]): {
  level: ThreatLevel;
  count: number;
} {
  let level: ThreatLevel = 'none';
  let count = 0;
  for (const actor of actors) {
    if (!actor.alive) continue;
    const threat = threatOf(actor.awareness);
    if (RANK[threat] > RANK[level]) {
      level = threat;
      count = 1;
    } else if (threat === level && level !== 'none') count++;
  }
  return { level, count };
}

/**
 * Boss health as one wick per phase: fill 0..1 of each, first wick burns first.
 * `thresholds` are the phase start fractions in descending order, beginning with 1.
 */
export function wickFills(hpFraction: number, thresholds: readonly number[]): number[] {
  return thresholds.map((top, i) => {
    const bottom = thresholds[i + 1] ?? 0;
    return Math.min(1, Math.max(0, (hpFraction - bottom) / Math.max(1e-6, top - bottom)));
  });
}

/** Deterministic 0..1 noise for the crack shape. */
const jitter = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * The health line as two SVG paths over `width`×`height`: the whole part, and the cracked remainder.
 * The crack gets wider and more jagged as more health is gone.
 */
export function crackPaths(fraction: number, width: number, height: number): { whole: string; broken: string } {
  const mid = height / 2;
  const f = Math.min(1, Math.max(0, fraction));
  const end = +(width * f).toFixed(1);
  const whole = f > 0 ? `M0 ${mid}H${end}` : '';
  if (f >= 1) return { whole, broken: '' };
  const amplitude = (height / 2 - 1) * Math.min(1, 0.35 + (1 - f));
  const step = 7;
  let broken = `M${end} ${mid}`;
  for (let i = 1, x = end + step; x < width; i++, x += step + jitter(i) * 4) {
    const y = mid + (i % 2 === 0 ? 1 : -1) * amplitude * (0.35 + 0.65 * jitter(i + 40));
    // Every fourth segment is a gap: the line is broken, not just bent.
    broken += `${jitter(i + 80) < 0.25 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return { whole, broken: `${broken}L${width} ${mid}` };
}

/** "m:ss" or "s:mm:ss". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(total % 60)}` : `${m}:${two(total % 60)}`;
}
