/** Only the WebGL backing store changes. Camera coordinates and the DOM keep their CSS size. */
export type Quality = 'auto' | 'high' | 'medium' | 'low';
const SCALE = [1, 0.9, 0.8, 0.7, 0.625] as const;
const MANUAL = { high: 0, medium: 2, low: 4 };

/** A frame this late has missed its turn on a 60 Hz screen; 144 Hz screens show 6.9, 13.9 and 20.8. */
const LATE_MS = 20;
const WINDOW_MS = 1000;
/** Share of late frames that is felt as stutter, and the share that is as good as none. */
const FELT = 0.05;
const CLEAN = 0.03;
/** Steps down that save less than this share of the late frames were not worth their pixels. */
const HELPS = 0.25;
/** Far over budget one step changes nothing yet: judge after this many. */
const JUDGE_AFTER = 2;
/** Clean time before a finer picture is tried again; doubles whenever the try fails. */
const RETRY_MS = 6000;
const RETRY_MAX_MS = 96000;

/**
 * Steps the resolution down while frames come late and back up when they no longer do. The screen's
 * own rhythm hides how much headroom there is, so going up is a try: it is taken back if it stutters.
 */
export class QualityLadder {
  private mode: Quality = 'auto';
  private step = 0;
  private frames = 0;
  private elapsed = 0;
  private late = 0;
  private badWindows = 0;
  private cleanMs = 0;
  private retryMs = RETRY_MS;
  /** Late share before the current descent, until that has shown whether it helps. */
  private before: number | null = null;
  private descent = 0;
  /** The last change was a try upwards. */
  private trying = false;
  /** Fewer pixels did not help: the processor is the slow part, so stay for this long. */
  private holdMs = 0;

  get scale(): number {
    return SCALE[this.step]!;
  }

  set(mode: Quality): boolean {
    if (this.mode === mode) return false;
    this.mode = mode;
    this.reset();
    if (mode !== 'auto') this.step = MANUAL[mode];
    return true;
  }

  /** A room was just built: what was counted says nothing about it. The step and its history stay. */
  reset(): void {
    this.frames = this.elapsed = this.late = this.badWindows = this.cleanMs = this.holdMs = 0;
    this.before = null;
    this.descent = 0;
    this.trying = false;
  }

  /** Feed every frame; true when `scale` changed. Loading and compiling pauses do not count. */
  sample(ms: number): boolean {
    if (this.mode !== 'auto' || ms <= 0 || ms > 80) return false;
    this.frames++;
    this.elapsed += ms;
    if (ms > LATE_MS) this.late++;
    if (this.elapsed < WINDOW_MS) return false;
    const share = this.late / this.frames;
    const span = this.elapsed;
    this.frames = this.elapsed = this.late = 0;
    this.holdMs = Math.max(0, this.holdMs - span);

    if (share <= FELT) {
      this.badWindows = 0;
      this.before = null;
      this.cleanMs = share <= CLEAN ? this.cleanMs + span : 0;
      if (this.cleanMs < this.retryMs) return false;
      // Settled at full size, or a try that lasted: the next one may come soon again.
      if (this.step === 0 || this.trying) this.retryMs = RETRY_MS;
      this.trying = this.step > 0;
      return this.move(-1);
    }
    this.cleanMs = 0;
    // One bad second is a door, an alarm, another program.
    if (++this.badWindows < 2 || this.holdMs > 0) return false;
    if (this.before !== null && share <= this.before * (1 - HELPS)) this.before = null;
    if (this.before !== null && this.descent >= JUDGE_AFTER) {
      this.before = null;
      this.holdMs = this.retryMs = Math.min(RETRY_MAX_MS, this.retryMs * 2);
      return this.move(-this.descent);
    }
    if (this.trying) this.retryMs = Math.min(RETRY_MAX_MS, this.retryMs * 2);
    this.trying = false;
    if (this.before === null) {
      this.before = share;
      this.descent = 0;
    }
    if (!this.move(1)) return false;
    this.descent++;
    return true;
  }

  private move(by: number): boolean {
    const next = Math.min(SCALE.length - 1, Math.max(0, this.step + by));
    this.badWindows = this.cleanMs = 0;
    if (next === this.step) return false;
    this.step = next;
    return true;
  }
}
