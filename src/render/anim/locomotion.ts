/** Speed-weighted gait blending with a shared phase: cadence follows the measured stride. */
export interface Gait {
  /** Seconds per cycle at natural speed. */
  readonly duration: number;
  /** Natural ground speed, m/s. */
  readonly stride: number;
}

export interface GaitMix {
  /** 0 = standing, 1 = fully in the gait cycle. */
  move: number;
  /** Share of the faster gait. */
  run: number;
  /** Cycles per second. */
  rate: number;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
};

const MAX_RATE = 3.2;

export function mixGait(out: GaitMix, speed: number, slow: Gait, fast: Gait | null): GaitMix {
  out.move = smooth(0.08, Math.min(0.9, slow.stride * 0.8), speed);
  out.run = fast ? smooth(slow.stride * 1.15, fast.stride * 0.95, speed) : 0;
  const slowLength = slow.stride * slow.duration;
  const fastLength = fast ? fast.stride * fast.duration : slowLength;
  const length = slowLength + (fastLength - slowLength) * out.run;
  // Below the idle blend the cycle keeps a little pace instead of freezing mid-step.
  out.rate = speed < 0.08 ? 0 : Math.min(MAX_RATE, Math.max(0.45, speed / length));
  return out;
}

export interface Heading {
  /** True when the body travels backwards relative to where it faces. */
  back: boolean;
  /** Yaw to turn the legs by so the feet follow the travel direction, radians. */
  hipYaw: number;
}

const MAX_HIP_YAW = 1.4;

/** `angle` is travel direction minus facing, wrapped to (-π, π]. Hysteresis avoids flicker at 90°. */
export function legHeading(out: Heading, angle: number): Heading {
  const abs = Math.abs(angle);
  if (out.back ? abs < 1.4 : abs > 1.9) out.back = !out.back;
  const yaw = out.back ? angle - Math.sign(angle || 1) * Math.PI : angle;
  out.hipYaw = Math.min(MAX_HIP_YAW, Math.max(-MAX_HIP_YAW, yaw));
  return out;
}
