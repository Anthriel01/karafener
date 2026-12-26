import { courtyards, playhouse } from './precincts';
import type { LevelDef } from '../../sim/contracts/level';
import type { AssetKey } from './manifest';
import type { Place, Skin } from './skins';

const turn = Math.PI / 2;
const fit = (asset: AssetKey, height: number): Skin => (place, _rng, { x, z, w, d }) => {
  place(asset, x + w / 2, z + d / 2, 0, {
    rot: w < d ? turn : 0, size: [Math.max(w, d), height, Math.min(w, d)],
  });
};

const kiln: Skin = (place, _rng, { x, z, w, d }) => {
  const cx = x + w / 2, cz = z + d / 2;
  place('plinth', cx, cz, -0.05, { size: [w - 0.6, 1.95, d - 0.6], shade: 0.38 });
  for (const rot of [0, turn]) {
    const px = rot ? x + w - 0.24 : cx, pz = rot ? cz : z + d - 0.24;
    place('lattice', px, pz, 0, { rot, size: [rot ? d : w, 1.95, 0.48], shade: 0.78 });
    place('ledge', px, pz, 1.86, { rot, size: [rot ? d : w, 0.23, 0.56] });
  }
  place('flue', cx, cz, 1.75, { size: [w * 0.76, 1.35, d * 0.76] });
  place('chimney', cx, cz, 2.75, { size: [1.23, 1.1, 1.23] });
};

const grove: Skin = (place, rng, { x, z, w, d }) => {
  const across = w > d;
  place('hedge', x + w / 2, z + d / 2, -0.08,
    { rot: across ? turn : 0, size: [Math.min(w, d), 1.1, Math.max(w, d)] });
  for (const t of [0.25, 0.73]) {
    place('cypress', x + w * (across ? t : 0.5), z + d * (across ? 0.5 : t), 0.21,
      { size: [1.6, rng.range(2.65, 3.65), 1.6], rot: rng.range(0, turn), shade: 1.35 });
  }
};

const writing: Skin = (place, rng, r, height) => {
  fit('workbench', 0.9)(place, rng, r, height);
  place('book', r.x + 0.6, r.z + 0.48, 0.91, { scale: 1.65, rot: 0.25 });
  place('folio', r.x + r.w / 2, r.z + 0.85, 0.91, { scale: 2.4, rot: -0.2 });
  place('wax', r.x + r.w - 0.48, r.z + 0.47, 0.9, { scale: 1.4 });
};

export const lateSkins: Record<string, Skin> = {
  'forge/anvil': fit('anvil', 0.93), 'forge/bench': fit('workbench', 0.94), 'forge/kiln': kiln,
  'court/grove': grove,
  'court/hedge': (place, _rng, { x, z, w, d }) => {
    place('hedge', x + w / 2, z + d / 2, 0, { size: [d, 0.92, w], rot: turn });
  },
  'court/fountain': (place, rng, r, h) => {
    fit('fountain', 1.15)(place, rng, r, h);
    place('fluted', r.x + r.w / 2, r.z + r.d / 2, 0.2, { size: [0.92, 1.86, 0.92] });
    place('fountain', r.x + r.w / 2, r.z + r.d / 2, 1.84, { size: [1.72, 0.55, 1.72] });
  },
  'refuge/terms': writing,
  'refuge/wardrobe': (place, rng, r, h) => {
    fit('shelf', 2.3)(place, rng, r, h);
    for (const offset of [-0.75, 0.72]) {
      place('woven', r.x + r.w - 0.05, r.z + r.d / 2 + offset, 0.42,
        { size: [1.08, 1.68, 0.24], rot: turn, shade: offset < 0 ? 0.64 : 1.3 });
    }
  },
  'refuge/names': (place, rng, r, h) => {
    fit('stone', 2.55)(place, rng, r, h);
    for (let i = 0; i < 3; i++) {
      place('rack', r.x + r.w / 2, r.z + r.d, 0.6 + 0.57 * i, { size: [2.95, 0.46, 0.15] });
    }
    place('ledge', r.x + r.w / 2, r.z + r.d / 2, 2.48, { size: [3.5, 0.22, 0.92] });
  },
  'stage/bench': (place, rng, r, h) => {
    fit('workbench', 0.86)(place, rng, r, h);
    place('dummy', r.x + 0.72, r.z + 0.52, 0.86, { scale: 0.41, rot: 0.38 });
    place('folio', r.x + 1.55, r.z + 0.75, 0.86, { scale: 1.7, rot: -0.27 });
    place('jar', r.x + r.w - 0.48, r.z + 0.47, 0.86, { scale: 0.6 });
  },
  'stage/stand': (place, rng, r, h) => {
    fit('workbench', 0.72)(place, rng, r, h);
    for (const t of [0.23, 0.68]) {
      const x = r.x + r.w * (r.w > r.d ? t : 0.5), z = r.z + r.d * (r.w > r.d ? 0.5 : t);
      place('dummy', x, z, 0.72, { scale: t < 0.5 ? 0.8 : 0.65, rot: r.w > r.d ? t : turn - t, node: 'puppet/' + r.x + '/' + r.z + '/' + (t < 0.5 ? 'left' : 'right') });
    }
  },
};

/** Only from the playable side. All architectural bays and machinery beyond the lip are scenery. */
export function precinct(place: Place, level: LevelDef) {
  const { w, d } = level.size;
  const gate = level.exits[0]!.rect;
  const cx = gate.x + gate.w / 2;
  place('arch', cx, -0.52, 0, { size: [4.45, 4.25, 1.12] });
  place('stoneTrim', cx, 0.12, 0, { size: [3.2, 3.3, 0.48] });
  place('stairs', cx, -3.1, 0, { size: [4, 2.45, 4.4] });
  place('ledge', cx, -0.52, 4.2, { size: [4.65, 0.35, 1.4] });
  for (const sign of [-1, 1]) place('banner', cx + sign * 1.82, 0.23, 0.92, { scale: 0.87 });
  if (level.theme !== 'cistern') return courtyards(place, level, cx);
  place('sea', w / 2, d / 2, -1.9, { size: [115, 1, 115] });
  place('plinth', w / 2 - 3.5, d / 2 - 3.5, -2.4, { size: [w + 7, 2.2, d + 7], shade: 0.55 });
  for (const [a, b, rot] of [[-4, cx - 2.2, 0], [cx + 2.2, w, 0], [0, d, turn]] as const) {
    const count = Math.max(1, Math.round((b - a) / 4.2)), length = (b - a) / count;
    for (let i = 0; i < count; i++) {
      const at = a + (i + 0.5) * length;
      const x = rot ? -0.6 : at, z = rot ? at : -0.6;
      const along = (asset: AssetKey, depth: number, y: number, size: [number, number, number], shade = 1) =>
        place(asset, x - (rot ? depth : 0), z - (rot ? 0 : depth), y, { size, rot, shade });
      along('colonnade', 0, 0, [length, 4.25, 1.1], 0.57);
      along('ledge', 0, 4.1, [length, 0.35, 1.45]);
      along('stone', 4, -0.2, [length, 4.8, 0.8], 0.47);
      along('lattice', 1.35, 0, [length, 4.2, 0.64], 0.47);
      along('votive', -0.45, 0, [0.6, 0.56, 0.55]);
    }
  }
  for (const rot of [0, turn]) {
    const length = rot ? d : w, n = Math.ceil(length / 3.3);
    for (let i = 0; i < n; i++) {
      const at = (i + 0.5) * length / n;
      const x = rot ? w : at, z = rot ? at : d;
      place('ledge', x, z, -0.13, { size: [length / n, 0.31, 0.4], rot });
      place('column', x, z, -2.15, { size: [0.72, 2.66, 0.72], shade: 0.63 });
      const px = rot ? w + 1.85 : at, pz = rot ? at : d + 1.85;
      place('jetty', px, pz, -1.94, { size: [length / n, 1.08, 3.65], rot });
    }
  }
  place('runner', cx, 4.9, 0.005, { size: [2.3, 0.035, 5.7] });
}

/** Movable parts stay out of the scenery merge. Each has its simulation id on the scene node. */
export function apparatus(place: Place, level: LevelDef) {
  const stage = level.theme === 'theatre';
  for (const { id, kind, rect: { x, z, w, d } } of level.screens ?? []) {
    const span = Math.max(w, d), rot = w < d ? turn : 0;
    const h = stage ? 3.36 : 2.12;
    const linen = kind === 'perde';
    place(linen ? 'cloth' : 'grille', x + w / 2, z + d / 2, 0.03,
      { rot, size: [span, h, Math.min(w, d)], node: 'screen/' + id });
    if (!stage) {
      for (const sign of [-1, 1]) {
        const end = sign * (span - 0.16) / 2;
        place('column', x + w / 2 + (rot ? 0 : end), z + d / 2 + (rot ? end : 0), 0,
          { size: [0.17, h + 0.18, 0.17] });
      }
    }
  }
  if (stage) {
    for (const x of [5.57, 18.43]) place('fluted', x, 9, 0, { size: [0.48, 3.94, 0.54] });
    playhouse(place);
  }
  for (const { id, pos: { x, z } } of level.bells ?? []) {
    place('bell', x, z, 0.99, { size: [1.55, 2.05, 1.55], node: 'bell/' + id });
    place('hook', x - 0.88, z, 0, { rot: turn, size: [0.36, 3.3, 2.15] });
  }
  for (const { id, pos: { x, z } } of level.hammers ?? []) {
    const arena = !!level.bells?.length;
    const y = arena ? 2.05 : 1.47;
    const yard = level.id === 'dokum-avlu';
    const pivot = z - (yard ? 3.44 : 2.1);
    place('sledge', x, pivot, y + (yard ? 0.83 : 0.25), {
      size: yard ? [1.24, 4, 2.12] : [0.72, 2.43, 1.25], shade: yard ? 1.65 : 1,
      tilt: turn + 0.12, node: 'hammer/' + id,
    });
    place('column', x, pivot, 0, { size: yard ? [0.8, y + 0.88, 0.8] : [0.48, y + 0.28, 0.48] });
    if (arena) place('floor/drain', x, z, -0.565, { size: [1.9, 0.59, 1.95] });
  }
  for (const { id, a, b } of level.conduits ?? []) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const rot = Math.atan2(-dz, dx), span = Math.hypot(dx, dz);
    place('gutter', (a.x + b.x) / 2, (a.z + b.z) / 2, -0.015,
      { size: [span - 0.25, 0.115, 0.39], rot, node: 'conduit/' + id });
    for (const [end, p] of [['a', a], ['b', b]] as const) {
      place('mouth', p.x, p.z, -0.04, { size: [0.83, 0.52, 0.8], node: 'conduit/' + id + '/' + end });
    }
  }
}
