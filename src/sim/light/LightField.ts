/** Light grid. Starts all dark; the light module writes layers into `intensity` and calls `touch`. */
import type { Vec2 } from '../../core/math';
import type { LightBalance } from '../contracts/balance';
import type { LightBand } from '../contracts/types';
import type { LightFieldView } from '../contracts/view';

export class LightField implements LightFieldView {
  readonly cellSize: number;
  readonly width: number;
  readonly height: number;
  readonly origin: Vec2 = { x: 0, z: 0 };
  readonly intensity: Float32Array;
  version = 0;

  constructor(
    size: { w: number; d: number },
    private readonly balance: LightBalance,
  ) {
    this.cellSize = balance.cellSize;
    this.width = Math.ceil(size.w / this.cellSize);
    this.height = Math.ceil(size.d / this.cellSize);
    this.intensity = new Float32Array(this.width * this.height);
  }

  /** Cell index of a world point, or -1 outside the grid. */
  indexAt(p: Readonly<Vec2>): number {
    const x = Math.floor((p.x - this.origin.x) / this.cellSize);
    const z = Math.floor((p.z - this.origin.z) / this.cellSize);
    return x < 0 || z < 0 || x >= this.width || z >= this.height ? -1 : z * this.width + x;
  }

  bandAt(p: Readonly<Vec2>): LightBand {
    const value = this.intensity[this.indexAt(p)] ?? 0;
    if (value >= this.balance.litThreshold) return 2;
    return value >= this.balance.twilightThreshold ? 1 : 0;
  }

  /** Call after writing `intensity`. */
  touch(): void {
    this.version++;
  }
}
