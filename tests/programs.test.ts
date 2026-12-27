import type { WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { ProgramSettler } from '../src/render/light/programs';

const program = (ready: boolean, usedTimes = 1) => ({
  ready,
  usedTimes,
  taken: 0,
  isReady() {
    return this.ready;
  },
  getUniforms() {
    this.taken++;
  },
});

describe('program settler', () => {
  it('takes each program in once, when it is ready and still in use', () => {
    const [done, late, gone] = [program(true), program(false), program(true, 0)];
    const settler = new ProgramSettler({ info: { programs: [done, late, gone] } } as unknown as WebGLRenderer);
    settler.step();
    expect(done.taken).toBe(0);
    settler.start();
    settler.step();
    expect([done.taken, late.taken, gone.taken]).toEqual([1, 0, 0]);
    late.ready = true;
    settler.start();
    for (let i = 0; i < 3; i++) settler.step();
    expect([done.taken, late.taken, gone.taken]).toEqual([1, 1, 0]);
  });
});
