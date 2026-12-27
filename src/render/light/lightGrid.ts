/** The sim's intensity grid as a filtered texture: smoothed slightly, faded when a lamp changes. */
import { DataTexture, LinearFilter, RedFormat, UnsignedByteType, Vector2, Vector4, type Texture } from 'three';
import type { LightBalance } from '../../sim/contracts/balance';
import type { LightFieldView } from '../../sim/contracts/view';

const FADE_MS = 150;

/** How one change of the field plays out: a dip, a wait, then the close. */
interface Envelope {
  dipMs: number;
  dip: number;
  waitMs: number;
  closeMs: number;
}

const PLAIN: Envelope = { dipMs: 0, dip: 0, waitMs: 0, closeMs: FADE_MS };

export interface GridUniforms {
  uKfGrid: { value: Texture };
  /** origin.x, origin.z, 1 / width in metres, 1 / depth in metres. */
  uKfXform: { value: Vector4 };
  /** Twilight and lit thresholds: the visible edges sit exactly on these values. */
  uKfBands: { value: Vector2 };
}

/** One 3 × 3 binomial pass: rounds shadow corners, leaves straight gradients (and thresholds) alone. */
export function smoothGrid(out: Float32Array, src: Float32Array, width: number, height: number): void {
  for (let z = 0; z < height; z++) {
    const up = Math.max(0, z - 1) * width;
    const row = z * width;
    const down = Math.min(height - 1, z + 1) * width;
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - 1);
      const r = Math.min(width - 1, x + 1);
      out[row + x] =
        (src[up + l]! + 2 * src[up + x]! + src[up + r]! +
          2 * src[row + l]! + 4 * src[row + x]! + 2 * src[row + r]! +
          src[down + l]! + 2 * src[down + x]! + src[down + r]!) / 16;
    }
  }
}

const emptyTexture = (data: Uint8Array<ArrayBuffer>, width: number, height: number): DataTexture => {
  const texture = new DataTexture(data, width, height, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
};

export class LightGrid {
  readonly uniforms: GridUniforms;
  private data = new Uint8Array(1);
  private from = new Float32Array(1);
  private to = new Float32Array(1);
  private current = new Float32Array(1);
  private width = 0;
  private height = 0;
  private version = -1;
  private fade = 1;
  private age = 0;
  private envelope = PLAIN;
  private pending: Envelope | null = null;
  private texture: DataTexture;

  constructor(balance: LightBalance) {
    this.texture = emptyTexture(this.data, 1, 1);
    this.uniforms = {
      uKfGrid: { value: this.texture },
      uKfXform: { value: new Vector4(0, 0, 1, 1) },
      uKfBands: { value: new Vector2(balance.twilightThreshold, balance.litThreshold) },
    };
  }

  /**
   * Stages the next change: the light dips by `dip` over `dipMs`, stays until `waitMs`, then
   * closes over `closeMs`.
   */
  stage(dipMs: number, dip: number, waitMs: number, closeMs: number): void {
    this.pending = { dipMs, dip, waitMs, closeMs };
  }

  /** Forget the previous level so the next field appears without a fade. */
  reset(): void {
    this.width = 0;
    this.version = -1;
  }

  update(field: LightFieldView, dtMs: number): void {
    const fresh = field.width !== this.width || field.height !== this.height;
    if (fresh) this.allocate(field);
    if (field.version !== this.version) {
      this.version = field.version;
      this.from.set(this.current);
      smoothGrid(this.to, field.intensity, this.width, this.height);
      this.fade = 0;
      this.envelope = (fresh ? null : this.pending) ?? PLAIN;
      this.pending = null;
      this.age = fresh ? FADE_MS : 0;
    }
    if (this.fade >= 1) return;
    this.age += dtMs;
    const { dipMs, dip, waitMs, closeMs } = this.envelope;
    const dipped = dipMs > 0 ? dip * Math.min(1, this.age / dipMs) : 0;
    this.fade = this.age < waitMs ? dipped : Math.min(1, dip + (1 - dip) * ((this.age - waitMs) / closeMs));
    let changed = false;
    for (let i = 0; i < this.data.length; i++) {
      const v = this.from[i]! + (this.to[i]! - this.from[i]!) * this.fade;
      this.current[i] = v;
      const byte = Math.round(Math.min(1, v) * 255);
      if (byte !== this.data[i]) {
        this.data[i] = byte;
        changed = true;
      }
    }
    if (changed) this.texture.needsUpdate = true;
  }

  private allocate(field: LightFieldView): void {
    this.width = field.width;
    this.height = field.height;
    const size = this.width * this.height;
    this.data = new Uint8Array(size);
    this.from = new Float32Array(size);
    this.to = new Float32Array(size);
    this.current = new Float32Array(size);
    this.version = -1;
    this.texture.dispose();
    this.texture = emptyTexture(this.data, this.width, this.height);
    this.uniforms.uKfGrid.value = this.texture;
    this.uniforms.uKfXform.value.set(
      field.origin.x,
      field.origin.z,
      1 / (field.width * field.cellSize),
      1 / (field.height * field.cellSize),
    );
  }

  dispose(): void {
    this.texture.dispose();
  }
}
