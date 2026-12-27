import type { WebGLProgram, WebGLRenderer } from 'three';

/** At most this much of a frame, ms; one program may overrun it. */
const BUDGET_MS = 3;

/** three knows it, its types do not. */
type Program = WebGLProgram & { isReady(): boolean };

/**
 * `compile` only starts the work. The first draw with a program waits for its link and reads it back,
 * a tenth of a second in the middle of a fight for an effect nobody has seen yet. This takes every
 * program in as soon as the driver has it ready, a few a frame.
 */
export class ProgramSettler {
  private readonly waiting: Program[] = [];
  private readonly known = new WeakSet<object>();

  constructor(private readonly gl: WebGLRenderer) {}

  /** After a compile: queue what is new. */
  start(): void {
    for (const program of (this.gl.info.programs ?? []) as Program[]) {
      if (this.known.has(program)) continue;
      this.known.add(program);
      this.waiting.push(program);
    }
  }

  /** Once per frame. */
  step(): void {
    if (this.waiting.length === 0) return;
    const until = performance.now() + BUDGET_MS;
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const program = this.waiting[i]!;
      // Deleted with its last material before its turn came.
      const gone = program.usedTimes <= 0;
      if (!gone && !program.isReady()) continue;
      this.waiting.splice(i, 1);
      if (gone) continue;
      program.getUniforms();
      if (performance.now() >= until) return;
    }
  }
}
