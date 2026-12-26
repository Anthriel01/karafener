/** Fixed-step accumulator: feed it real frame time, it runs whole simulation steps. */
export interface FixedLoopOptions {
  /** Length of one step in milliseconds. */
  stepMs: number;
  /** Most steps run by a single `advance`; time beyond that is dropped to avoid a spiral of death. */
  maxSteps: number;
}

export class FixedLoop {
  private accumulatorMs = 0;

  constructor(private readonly options: FixedLoopOptions) {}

  /**
   * Runs as many steps as `frameMs` allows and returns the interpolation alpha in [0, 1):
   * how far between the previous and the current sim state the renderer should draw.
   */
  advance(frameMs: number, step: () => void): number {
    const { stepMs, maxSteps } = this.options;
    this.accumulatorMs += Math.max(0, frameMs);
    let steps = 0;
    // Small epsilon so that e.g. exactly two 60 Hz frames are not lost to rounding.
    while (this.accumulatorMs >= stepMs - 1e-9 && steps < maxSteps) {
      this.accumulatorMs -= stepMs;
      steps++;
      step();
    }
    if (this.accumulatorMs >= stepMs) this.accumulatorMs %= stepMs;
    return Math.max(0, this.accumulatorMs / stepMs);
  }

  reset(): void {
    this.accumulatorMs = 0;
  }
}
