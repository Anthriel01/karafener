/**
 * Start transition on the title painting: every lit window and lamp goes out, the farthest first,
 * as if the light ran back into the hero's lantern; the lantern goes last and the screen is ink.
 * Works on the painting's own pixels, so there is nothing to draw by hand.
 */
const W = 672;
const H = 378;
/** The lantern in the painting, as fractions of the image. */
const LANTERN = { x: 421 / 1344, y: 520 / 756 };
const INK = [14, 20, 22] as const;
const DRAIN_MS = 1500;
const PLAIN_MS = 260;

export interface Drain {
  done: Promise<void>;
  skip(): void;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** `plain` replaces the effect with a short fade (reduced flashing / missing picture). */
export function lightDrain(host: HTMLElement, image: HTMLImageElement, plain: boolean): Drain {
  const canvas = document.createElement('canvas');
  canvas.className = 'drain';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => (finish = resolve));
  const effect = !plain && ctx && image.complete && image.naturalWidth > 0;
  const duration = effect ? DRAIN_MS : PLAIN_MS;

  let paint: (t: number) => void;
  if (effect) {
    ctx.drawImage(image, 0, 0, W, H);
    const source = ctx.getImageData(0, 0, W, H).data;
    const frame = ctx.createImageData(W, H);
    const lantern = { x: LANTERN.x * W, y: LANTERN.y * H };
    const reach = Math.hypot(Math.max(lantern.x, W - lantern.x), Math.max(lantern.y, H - lantern.y));
    const distance = new Float32Array(W * H);
    const warmth = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      distance[i] = Math.hypot((i % W) - lantern.x, Math.floor(i / W) - lantern.y) / reach;
      const r = source[i * 4] as number;
      const b = source[i * 4 + 2] as number;
      warmth[i] = clamp01((r - b - 18) / 60) * clamp01((r - 70) / 90);
    }
    paint = (t) => {
      const data = frame.data;
      const night = clamp01(t / 0.75);
      const last = clamp01((t - 0.8) / 0.2);
      for (let i = 0; i < W * H; i++) {
        const o = i * 4;
        const r = source[o] as number;
        const g = source[o + 1] as number;
        const b = source[o + 2] as number;
        const d = distance[i] as number;
        const warm = warmth[i] as number;
        // When this pixel's light is pulled out: far lights first.
        const goes = 0.1 + (1 - d) * 0.68;
        const gone = clamp01((t - goes) / 0.07);
        const lum = 0.3 * r + 0.55 * g + 0.15 * b;
        // What the pixel looks like with its own light gone.
        const dr = lum * 0.16;
        const dg = lum * 0.24;
        const db = lum * 0.3;
        // Unlit stone only dims; a light flares briefly as it is drawn out.
        const tug = 1 + 0.35 * warm * clamp01(1 - Math.abs(t - goes) / 0.07);
        const keep = warm * (1 - gone) + (1 - warm) * (1 - night * 0.8);
        let cr = dr + (r * tug - dr) * keep;
        let cg = dg + (g * tug - dg) * keep;
        let cb = db + (b * tug - db) * keep;
        const fade = d < 0.07 ? clamp01((t - 0.92) / 0.08) : last;
        cr += (INK[0] - cr) * fade;
        cg += (INK[1] - cg) * fade;
        cb += (INK[2] - cb) * fade;
        data[o] = cr;
        data[o + 1] = cg;
        data[o + 2] = cb;
        data[o + 3] = 255;
      }
      ctx.putImageData(frame, 0, 0);
    };
  } else {
    paint = (t) => {
      canvas.style.background = `rgb(${INK.join(' ')} / ${t})`;
    };
    canvas.width = canvas.height = 1;
  }

  host.classList.add('draining');
  image.after(canvas);
  let start = -1;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    paint(1);
    finish();
  };
  const step = (now: number) => {
    if (over) return;
    if (start < 0) start = now;
    const t = (now - start) / duration;
    if (t >= 1) return end();
    paint(t);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return { done, skip: end };
}
