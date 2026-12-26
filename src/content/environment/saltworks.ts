import { rectContains } from '../../core/geometry';
import type { Rect } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { LevelDef } from '../../sim/contracts/level';
import { heightAt } from '../../sim/world/terrain';
import type { Piece, Place, Skin } from './skins';

const turn = Math.PI / 2;

/** Cut unsplit floor definitions at changes of slope before tiling. Authored beds already align. */
export function floorRects(rect: Rect, terrain: LevelDef['terrain']): Rect[] {
  let parts = [rect];
  for (const { rect: r } of terrain ?? []) {
    parts = parts.flatMap(p => {
      const x = Math.max(p.x, r.x), z = Math.max(p.z, r.z);
      const right = Math.min(p.x + p.w, r.x + r.w), bottom = Math.min(p.z + p.d, r.z + r.d);
      if (x >= right || z >= bottom) return [p];
      return [
        { x: p.x, z: p.z, w: p.w, d: z - p.z },
        { x: p.x, z, w: x - p.x, d: bottom - z },
        { x, z, w: right - x, d: bottom - z },
        { x: right, z, w: p.x + p.w - right, d: bottom - z },
        { x: p.x, z: bottom, w: p.w, d: p.z + p.d - bottom },
      ].filter(tile => tile.w > 1e-6 && tile.d > 1e-6);
    });
  }
  return parts;
}

/** A slight shear keeps the ends of the board decks flush with the landing, even across rotated tiles. */
export function seat(level: LevelDef, piece: Piece) {
  const patch = level.terrain?.find(p => rectContains(p.rect, piece));
  if (!patch) return;
  piece.y += heightAt(level, piece);
  if (patch.kind !== 'ramp') return;
  if (piece.asset.startsWith('floor/') || piece.asset === 'rail') {
    piece.slope = { axis: patch.axis, rise: (patch.to - patch.from) / (patch.axis === 'x' ? patch.rect.w : patch.rect.d) };
  }
}

const heap: Skin = (place, rng, { x, z, w, d }, height) => {
  const h = height === 'high' ? 1.88 : 0.9;
  const rot = w > d ? 0 : turn;
  const long = Math.max(w, d), short = Math.min(w, d);
  const cx = x + w / 2, cz = z + d / 2;
  place('saltPile', cx, cz, -0.06, { rot, size: [long * 1.07, h * 0.74, short * 1.09], shade: 0.89 });
  const count = Math.max(2, Math.round(long / 1.3));
  for (let i = 0; i < count; i++) {
    const offset = ((i + 0.5) / count - 0.5) * long * 0.82;
    const rise = i === (count >> 1) ? h : h * rng.range(0.55, 0.91);
    place(i % 2 ? 'scatter' : 'crystals', cx + (rot ? 0 : offset), cz + (rot ? offset : 0), -0.03, {
      rot: rot + rng.range(-0.38, 0.38), size: [long * 1.26 / count, rise, short * 0.92], shade: rng.range(0.79, 1.04),
    });
  }
};

const rail: Skin = (place, _rng, { x, z, w, d }) => {
  const span = Math.max(w, d), count = Math.ceil(span / 2);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    place('rail', x + w * (w > d ? t : 0.5), z + d * (d > w ? t : 0.5), -0.04,
      { rot: w > d ? 0 : turn, size: [span / count, 0.64, 0.16] });
  }
};

const sheathing = (kind: 'store' | 'shutter' | 'sluice'): Skin => (place, rng, { x, z, w, d }) => {
  const across = w > d;
  const span = Math.max(w, d), width = Math.min(w, d);
  const n = Math.ceil(span / 2.75), step = span / n;
  const h = kind === 'shutter' ? 2.5 : kind === 'store' ? 2.16 : 1.8;
  const rot = across ? turn : 0;
  for (let i = 0; i < n; i++) {
    const offset = step * (i + 0.5);
    const px = x + (across ? offset : w / 2), pz = z + (across ? d / 2 : offset);
    const panel = kind === 'shutter' ? 'shutterDoor' : kind === 'store' && i % 2 ? 'vent' : 'shutter';
    place(panel, px, pz, 0, { rot, size: [width * 0.8, h, step], shade: rng.range(0.82, 1.16) });
  }
  for (let i = 0; i <= n; i++) {
    const offset = 0.13 + (span - 0.26) * i / n;
    place('timber', x + (across ? offset : w / 2), z + (across ? d / 2 : offset), 0,
      { size: [0.29, h + 0.28, 0.29] });
  }
  place('gable', x + w / 2, z + d / 2, h, { rot: across ? 0 : turn, size: [span + 0.12, 0.2, width] });
  if (kind === 'sluice') {
    place('paddles', x + w / 2, z + d / 2, h - 0.68, { rot, size: [0.84, 1.52, 1.52] });
  }
};

const shed: Skin = (place, rng, { x, z, w, d }) => {
  const height = rng.range(2.35, 3.15);
  const cx = x + w / 2, cz = z + d / 2;
  place('plinth', cx, cz, -0.08, { size: [w - 0.52, height, d - 0.52], shade: 0.47 });
  for (const rot of [0, turn]) {
    const span = rot ? d : w;
    const n = Math.max(2, Math.round(span / 2.35));
    for (let j = 0; j < n; j++) {
      const px = rot ? x + w - 0.16 : x + (j + 0.5) * span / n;
      const pz = rot ? z + (j + 0.5) * span / n : z + d - 0.16;
      if (j === 0) place('shutterDoor', px, pz, 0, { rot: rot + turn, size: [0.32, height, span / n] });
      else place('truss', px, pz, 0, { rot, size: [span / n, height, 0.35], shade: rng.range(0.82, 1.08) });
    }
    place('gable', rot ? x + w : cx, rot ? cz : z + d, height - 0.23,
      { rot, size: [span + 0.31, 0.29, 0.53] });
  }
  place('kilnRoof', cx, cz, height - 0.16, { size: [w + 0.67, Math.min(w, d) * 0.51, d + 0.67] });
  if (rng.next() > 0.42) place('chimney', cx + w * 0.25, cz, height + 0.5, { scale: 1.42 });
};

export const saltSkins: Record<string, Skin> = {
  'salt/heap': heap, 'salt/rail': rail, 'salt/shed': shed, 'salt/sluice': sheathing('sluice'),
  'salt/store': sheathing('store'), 'salt/shutter': sheathing('shutter'),
};

function foundation(place: Place, r: Rect, top: number) {
  const n = Math.ceil(r.w / 3.2), m = Math.ceil(r.d / 3.2);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    if (i && j && i < n - 1 && j < m - 1) continue;
    place('plinth', r.x + (i + 0.5) * r.w / n, r.z + (j + 0.5) * r.d / m, -0.22,
      { size: [r.w / n, top + 0.09, r.d / m], shade: 0.7 });
  }
}

/** Drying pans above the tide. Everything placed here is outside the playable volume. */
export function saltBanks(place: Place, rng: Rng, level: LevelDef) {
  const { w, d } = level.size;
  const gate = level.exits[0]!.rect;
  const cx = gate.x + gate.w / 2;
  const y = heightAt(level, { x: cx, z: 0 });
  place('sea', w / 2, d / 2, -1.56, { size: [130, 1, 130] });
  place('plinth', w / 2, d / 2, -2.34, { size: [w, 2.19, d] });
  for (const patch of level.terrain ?? []) {
    if (patch.kind === 'platform') foundation(place, patch.rect, patch.y);
    else {
      const { rect: r, axis } = patch;
      const span = axis === 'z' ? r.d : r.w;
      for (let i = 0; i < span; i += 1.5) {
        const t = (i + 0.4) / span;
        if (t >= 1) break;
        for (const side of [0.07, 0.93]) {
          const x = r.x + r.w * (axis === 'z' ? side : t), z = r.z + r.d * (axis === 'z' ? t : side);
          place('timber', x, z, -0.32, { size: [0.27, heightAt(level, { x, z }) + 0.23, 0.27] });
        }
      }
    }
  }
  place('arch', cx, -0.54, y, { size: [4.6, 4.2, 1.12] });
  place('stoneTrim', cx, 0.09, y, { size: [3.15, 3.24, 0.56] });
  place('stairs', cx, -3.08, y, { size: [4.4, 2.62, 4.5] });
  place('kilnRoof', cx, -1.3, y + 4.1, { rot: turn, size: [3.2, 1.45, 5.05] });
  for (const dx of [-1.8, 1.8]) place('banner', cx + dx, 0.25, y + 0.85, { scale: 0.9 });
  // Stagger the warehouses, with an inlet and a wheel between the drying sheds.
  for (const west of [false, true]) {
    const length = west ? d : w;
    const n = Math.ceil(length / 2.6), step = length / n;
    for (let i = 0; i < n; i++) {
      const at = (i + 0.5) * step;
      const px = west ? w : at, pz = west ? at : d;
      place('plinth', px, pz, -2.18, { size: [step, 2.04, 0.36], rot: west ? turn : 0 });
      place('ledge', px, pz, -0.13, { size: [step, 0.23, 0.28], rot: west ? turn : 0 });
      if (i % 2) place('timber', px, pz, -1.83, { size: [0.35, 2.24, 0.35] });
    }
    const rows: [number, number][] = west ? [[-4, d]] : [[0, cx - 2.3], [cx + 2.3, w]];
    for (const [a, b] of rows) {
      const bays = Math.max(1, Math.round((b - a) / 5.7)), span = (b - a) / bays;
      for (let i = 0; i < bays; i++) {
        const at = a + span * i;
        const h = heightAt(level, { x: west ? 0 : at + span / 2, z: west ? at + span / 2 : 0 });
        const r = west ? { x: -5.6, z: at, w: 5.3, d: span } : { x: at, z: -5.6, w: span, d: 5.3 };
        place('plinth', r.x + r.w / 2, r.z + r.d / 2, -2.36, { size: [r.w, h + 2.36, r.d] });
        const onBank: Place = (asset, x, z, dy, opts) => place(asset, x, z, h + dy, opts);
        if ((i + (west ? 1 : 0)) % 3 === 1) {
          heap(onBank, rng, r, 'high');
          onBank('leanTo', r.x + 2.35, r.z + 2.65, 0, { size: [4.8, 4.3, 4.8] });
        } else shed(onBank, rng, r, 'high');
      }
    }
  }
  const millAt = d * (level.terrain ? 0.34 : 0.69);
  place('mill', w + 0.82, millAt, -2.6, { size: [1.65, 4.35, 4.35], shade: 0.64 });
  for (const z of [millAt - 2.45, millAt + 2.45]) {
    place('jetty', w + 2, z, -1.85, { size: [4.1, 1.24, 1.3] });
    place('dam', w + 3.9, z, -1.87, { size: [1.4, 2.33, 1.4] });
  }
  place('skiff', w + 3.74, d - 3.3, -1.8, { rot: -0.3, scale: 1.25 });
  const dock = w * (level.terrain ? 0.42 : 0.76);
  for (let j = 0; j < 3; j++) place('jetty', dock, d + 1.23 + j * 2.45, -1.75, { rot: 0, shade: 0.72 });
  rail(place, rng, { x: dock - 1.6, z: d - 0.13, w: 3.2, d: 0.22 }, 'low');
  rail(place, rng, { x: w - 0.14, z: millAt - 3.3, w: 0.22, d: 6.6 }, 'low');
  place('skiff', dock - 2.85, d + 3.65, -1.82, { rot: 0.18, scale: 1.18 });
  place('stack', dock + 0.1, d + 3.55, -0.6, { scale: 0.72, shade: 0.38 });
  place('rope', dock - 0.68, d + 1.8, -0.6, { scale: 0.74 });
}
