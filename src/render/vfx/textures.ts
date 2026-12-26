/** Small procedural textures for effects (soft glow): UI-like, not art. */
import { CanvasTexture, SRGBColorSpace } from 'three';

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
