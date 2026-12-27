/** Small procedural textures for effects (soft glow): UI-like, not art. */
import { CanvasTexture, DataTexture, LinearFilter, RedFormat, RepeatWrapping, SRGBColorSpace, UnsignedByteType } from 'three';

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return [element, element.getContext('2d')!];
}

let glow: CanvasTexture | null = null;

export function glowTexture(): CanvasTexture {
  if (glow) return glow;
  const [element, ctx] = canvas(64, 64);
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  glow = new CanvasTexture(element);
  glow.colorSpace = SRGBColorSpace;
  return glow;
}

const NOISE = 256;
let lattice: DataTexture | null = null;

/**
 * The random lattice of a value noise, so that a full-screen shader reads it instead of hashing four
 * corners per octave and pixel. Coordinates wrap at 256 and are signed: the middle of the screen is 0.
 */
export function noiseTexture(): DataTexture {
  if (lattice) return lattice;
  const data = new Uint8Array(NOISE * NOISE);
  const signed = (i: number): number => (i < NOISE / 2 ? i : i - NOISE);
  for (let y = 0; y < NOISE; y++) {
    for (let x = 0; x < NOISE; x++) {
      const h = Math.sin(signed(x) * 127.1 + signed(y) * 311.7) * 43758.5453;
      data[y * NOISE + x] = Math.round((h - Math.floor(h)) * 255);
    }
  }
  lattice = new DataTexture(data, NOISE, NOISE, RedFormat, UnsignedByteType);
  lattice.wrapS = lattice.wrapT = RepeatWrapping;
  lattice.magFilter = lattice.minFilter = LinearFilter;
  lattice.unpackAlignment = 1;
  lattice.needsUpdate = true;
  return lattice;
}
