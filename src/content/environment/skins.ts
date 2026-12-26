import type { Rng } from '../../core/rng';
import type { Rect } from '../../core/math';
import type { BlockerHeight } from '../../sim/contracts/level';
import { lateSkins } from './workshops';
import { saltSkins } from './saltworks';
import type { AssetKey } from './manifest';

export interface Piece {
  asset: AssetKey;
  x: number;
  z: number;
  y: number;
  rot?: number;
  tilt?: number;
  scale?: number;
  /** Absolute local width, height and depth in metres, before rotation. */
  size?: [number, number, number];
  shade?: number;
  tint?: number;
  line?: string;
  /** Independently addressable scenery, excluded from static batches. */
  node?: string;
  slope?: { axis: 'x' | 'z'; rise: number };
}

export type Place = (asset: AssetKey, x: number, z: number, y: number, options?: Omit<Piece, 'asset' | 'x' | 'z' | 'y'>) => void;
export const quarter = Math.PI / 2;
export type Skin = (place: Place, rng: Rng, r: Rect, height: BlockerHeight) => void;

const wall: Skin = (place, rng, { x, z, w, d }, height) => {
  const alongX = w >= d;
  const span = Math.max(w, d), width = Math.min(w, d);
  const n = Math.max(1, Math.round(span / 3.5));
  const h = height === 'high' ? 1.82 : 0.92;
  const rot = alongX ? 0 : quarter;
  for (let i = 0; i < n; i++) {
    const offset = (i + 0.5) * span / n;
    place('stone', x + (alongX ? offset : w / 2), z + (alongX ? d / 2 : offset), 0,
      { rot, size: [span / n, h, width], shade: rng.range(0.86, 1) });
  }
  for (const offset of [width / 2, span - width / 2]) {
    place('pier', x + (alongX ? offset : w / 2), z + (alongX ? d / 2 : offset), 0,
      { size: [width + 0.02, h + 0.12, width + 0.02] });
  }
};

const cargo = (asset: 'bale' | 'box' | 'cask'): Skin => (place, rng, { x, z, w, d }, height) => {
  const across = w >= d;
  const length = Math.max(w, d);
  const rows = Math.max(1, Math.round(Math.min(w, d) / 1.1));
  const n = Math.max(1, Math.round(length / (asset === 'bale' ? 1.48 : 1.04)));
  const step = length / n, width = Math.min(w, d) / rows;
  const h = asset === 'bale' ? 0.83 : 0.96;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const cx = x + (across ? (i + 0.5) * step : (j + 0.5) * width);
    const cz = z + (across ? (j + 0.5) * width : (i + 0.5) * step);
    const rot = (across ? 0 : quarter) + rng.range(-0.04, 0.04);
    place(asset, cx, cz, 0, { rot, size: [step * 0.99, h, width], shade: rng.range(0.76, 1.13) });
    if (height === 'high') {
      place(asset, cx, cz, h - 0.018, {
        rot: rot + rng.range(-0.06, 0.06), size: [step * 0.96, h * 0.94, width * 0.95],
        shade: rng.range(0.82, 1.06),
      });
    } else if (asset === 'box' && rng.next() < 0.4) place('rope', cx, cz, h, { scale: 0.56, rot });
  }
};

/** Houses only occupy the camera-far boundaries. Both visible elevations receive a facade. */
export function house(place: Place, rng: Rng, r: Rect, base: number, h: number, dome = false) {
  const { x, z, w, d } = r;
  const cx = x + w / 2, cz = z + d / 2;
  const shade = rng.range(0.68, 0.97);
  place('plinth', cx, cz, base, { size: [w - 0.5, h, d - 0.5], shade: shade * 0.55 });
  const storeys = Math.max(1, Math.round(h / 3.25));
  const rise = h / storeys;
  for (const rot of [0, quarter]) {
    const span = rot ? d : w;
    const bays = Math.max(1, Math.round(span / 2.9));
    const step = span / bays;
    for (let i = 0; i < bays; i++) {
      const px = rot ? x + w - 0.19 : x + (i + 0.5) * step;
      const pz = rot ? z + (i + 0.5) * step : z + d - 0.19;
      for (let j = 0; j < storeys; j++) {
        const y = base + j * rise;
        const face = j === 0 && i === 0 ? 'door' : rng.pick(['plaster', 'lattice', 'plaster', 'shutters'] as const);
        if (face === 'shutters') {
          place(face, px, pz, y, { size: [0.4, rise, step], rot: rot + quarter, shade });
        } else {
          place(face, px, pz, y, { size: [step, rise, 0.38], rot, shade });
          if (face !== 'door' && rng.next() < 0.55) {
            const glow = rng.range(0.48, 1);
            if (glow > 0.76) place('window', px, pz, y + (face === 'plaster' ? 0.58 : 0.48) * rise,
              { tilt: quarter, rot, size: [step * 0.6, 1, rise * 0.56], shade: glow });
          }
        }
        if (!j && face === 'door' && rng.next() < 0.62) {
          place('awning', px + (rot ? 0.46 : 0), pz + (rot ? 0 : 0.46), y + rise * 0.7,
            { rot: rot + quarter, size: [0.75, 0.76, step * 0.92], shade });
        }
      }
    }
    if (rng.next() < 0.57) {
      place('vine', rot ? x + w + 0.11 : x + 0.39, rot ? z + 0.35 : z + d + 0.11,
        base + h - 2.32, { size: [1.54, 2.45, 0.24], rot });
    }
    place('ledge', rot ? x + w - 0.15 : cx, rot ? cz : z + d - 0.15, base + h - 0.16,
      { rot, size: [span + 0.12, 0.24, 0.46], shade });
  }
  place('pier', x + w - 0.17, z + d - 0.17, base, { size: [0.51, h + 0.05, 0.51], shade });
  place(dome ? 'turret' : 'tiles', cx, cz, base + h - (dome ? 0 : 0.25),
    { size: [w + 0.53, Math.min(w, d) * (dome ? 0.57 : 0.49), d + 0.53], shade });
  if (!dome && rng.next() < 0.7) {
    place('chimney', cx + w * 0.27, cz, base + h + 0.25, { size: [0.58, 1.85, 0.58], shade });
  }
}

const single = (asset: AssetKey, height: number): Skin => (place, rng, { x, z, w, d }) => {
  const rot = w < d ? quarter : 0;
  place(asset, x + w / 2, z + d / 2, 0, {
    rot, size: [Math.max(w, d), height, Math.min(w, d)], shade: rng.range(0.93, 1.06),
  });
};

export const skins: Record<string, Skin> = {
  ...saltSkins, ...lateSkins,
  'wall/plaster': wall,
  'house/two-storey': (place, rng, r) => house(place, rng, r, 0, 6.3),
  'bales/tarred': cargo('bale'),
  'goods/crates': cargo('box'),
  'goods/casks': cargo('cask'),
  'goods/weighing': (place, rng, r, height) => {
    single('weighing', 0.82)(place, rng, r, height);
    place('sack', r.x + 0.4, r.z + 0.37, 0.82, { scale: 0.85 });
    place('jar', r.x + 1.48, r.z + 0.52, 0.82, { scale: 0.93 });
    place('rope', r.x + 1.08, r.z + 1.21, 0.82, { scale: 0.66 });
  },
  'goods/cart': single('cart', 1.11),
  'arcade/column': single('pier', 1.98),
  'oil/tun': single('tun', 1.45),
  cauldron: single('cauldron', 1.62),
};
