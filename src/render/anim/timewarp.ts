/**
 * The sim owns time. A strike clip is bent so that its contact frame falls exactly on the start of
 * the sim's `active` window, with the wind-back reached early and held as the telegraph.
 */
export interface Phases {
  readonly windup: number;
  readonly active: number;
  readonly recover: number;
}

export interface SwingSpec {
  start?: number;
  apex?: number;
  contact: number;
  follow?: number;
  end?: number;
  hold?: number;
}

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const easeIn = (t: number): number => t * t * (0.35 + 0.65 * t);
const easeInOut = (t: number): number => t * t * (3 - 2 * t);
const linear = (t: number): number => t;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function segment(t: number, t0: number, t1: number, a: number, b: number, ease: (x: number) => number): number {
  return t1 <= t0 ? b : a + (b - a) * ease(clamp01((t - t0) / (t1 - t0)));
}

/** Position 0..1 in the clip for an action `elapsedMs` old. Monotone; contact exactly at `windup`. */
export function warpTime(elapsedMs: number, phases: Phases, spec: SwingSpec): number {
  const contact = clamp01(spec.contact);
  const start = Math.min(spec.start ?? 0, contact);
  const apex = Math.min(Math.max(spec.apex ?? start, start), contact);
  const follow = Math.max(spec.follow ?? contact, contact);
  const end = Math.max(spec.end ?? 1, follow);
  const { windup, active, recover } = phases;
  const hold = windup * clamp01(spec.hold ?? 0.6);

  if (elapsedMs < hold) return segment(elapsedMs, 0, hold, start, apex, easeOut);
  if (elapsedMs < windup) return segment(elapsedMs, hold, windup, apex, contact, easeIn);
  if (elapsedMs < windup + active) return segment(elapsedMs, windup, windup + active, contact, follow, linear);
  return segment(elapsedMs, windup + active, windup + active + recover, follow, end, easeInOut);
}
