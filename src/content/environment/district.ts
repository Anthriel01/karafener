import type { Rng } from '../../core/rng';
import { createRng } from '../../core/rng';
import type { LevelDef } from '../../sim/contracts/level';
import type { ShiftRoom } from '../levels-next/shifts';
import { floorRects, saltBanks, seat } from './saltworks';
import { apparatus, precinct } from './workshops';
import { isAsset, fixtures } from './manifest';
import { house, quarter, skins, type Piece, type Place } from './skins';

function floor(place: Place, rng: Rng, level: LevelDef) {
  for (const { rect: area, asset, y = 0 } of level.floors) for (const rect of floorRects(area, level.terrain)) {
    if (!isAsset(asset)) throw new Error('Unknown floor ' + asset);
    const cols = Math.max(1, Math.round(rect.w / 2.65)), rows = Math.max(1, Math.round(rect.d / 2.65));
    const w = rect.w / cols, d = rect.d / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = rect.x + w * (i + 0.5), z = rect.z + d * (j + 0.5);
      const roll = rng.next();
      const key = asset === 'floor/salt' && roll < 0.19 ? 'floor/crust' : asset !== 'floor/stone' ? asset
        : roll < 0.16 ? 'floor/chipped' : roll < 0.19 ? 'floor/drain' : asset;
      const turn = level.terrain && asset === 'floor/wood' ? 0 : rng.int(4);
      const height = key === 'floor/drain' ? 0.59 : 0.12;
      place(key, x, z, y - height, { size: turn % 2 ? [d, height, w] : [w, height, d],
        rot: turn * quarter, shade: rng.range(0.89, 1.06) });
    }
  }
}

/** The paved quays sit above the tide. Keep full-height rigging outside the foreground sight lines. */
function waterfront(place: Place, rng: Rng, { size: { w, d }, theme }: LevelDef) {
  place('sea', w / 2, d / 2, -1.56, { size: [130, 1, 130] });
  place('plinth', w / 2, d / 2, -2.35, { size: [w, 2.18, d] });
  for (const side of [0, quarter]) {
    const length = side ? d : w;
    const bank = side ? w : d;
    const n = Math.ceil(length / 2.3), step = length / n;
    for (let j = 0; j < n; j++) {
      const at = (j + 0.5) * step;
      place('plinth', side ? bank - 0.26 : at, side ? at : bank - 0.26, -2.1,
        { size: [step, 1.98, 0.64], rot: side, shade: rng.range(0.76, 1) });
      place('ledge', side ? bank : at, side ? at : bank, -0.12,
        { size: [step, 0.24, 0.25], rot: side, shade: 0.85 });
      if (j % 3 === 0) place('rope', side ? bank + 0.37 : at, side ? at : bank + 0.37, -0.1,
        { tilt: quarter, rot: side, scale: 0.58, shade: 1.25 });
      if (j % 3 === 0) place('column', side ? bank + 0.14 : at, side ? at : bank + 0.14, -1.73,
        { size: [0.44, 2.15, 0.44], shade: 0.68 });
    }
    if (theme === 'oilworks') {
      // Receiving platforms below the furnace floor. Keep the vats below eye level.
      for (let j = 0; j < n; j++) {
        const at = (j + 0.5) * step;
        place('jetty', side ? bank + 1.28 : at, side ? at : bank + 1.28, -2.18,
          { size: [step, 1.42, 2.52], rot: side, shade: 0.61 });
        if (j % 3 === 0) place('box', side ? bank + 0.2 : at, side ? at : bank + 0.2, -0.12,
          { size: [1.06, 0.79, 0.73], rot: side, shade: 0.54 });
        if (j % 3 === 1 && (j !== 4 || side)) place('tun', side ? bank + 1.45 : at, side ? at : bank + 1.45, -0.98,
          { size: [2.8, 1.62, 1.9], rot: side, shade: 0.68 });
        if (j % 3 === 2) place('cask', side ? bank + 1.77 : at, side ? at : bank + 1.77, -0.97,
          { scale: j === 2 ? 1.2 : 0.83 });
        if (j === 4 && !side) place('stack', at, bank + 1.25, -0.92, { scale: 0.84, rot: 0.25 });
      }
      pipe(place, side ? bank + 0.22 : 0, side ? 0 : bank + 0.22, -0.33, length, side ? 0 : quarter);
      continue;
    }
    const wharf = length * (side ? 0.26 : 0.65);
    for (const offset of [-0.74, 0, 0.74]) {
      place('box', side ? bank + 0.17 : wharf + offset, side ? wharf + offset : bank + 0.17, -0.12,
        { size: [0.72, offset ? 0.85 : 0.66, 0.69], shade: 0.58, rot: side });
    }
    for (let i = 0; i < (side ? 2 : 3); i++) {
      const out = bank + 1.23 + i * 2.45;
      place('jetty', side ? out : wharf, side ? wharf : out, -1.75, { rot: side, shade: 0.74 });
    }
    const at = wharf - 2.65;
    place('skiff', side ? bank + 3.1 : at, side ? at : bank + 3.1, -1.82,
      { rot: side + rng.range(-0.22, 0.22), scale: 1.16, shade: 0.69 });
    place('rope', side ? bank + 1.18 : wharf - 0.38, side ? wharf : bank + 1.2, -0.58, { scale: 0.78 });
    if (!side) {
      place('box', wharf + 0.63, bank + 3.7, -0.6, { scale: 0.95, rot: 0.17 });
      place('cask', wharf - 0.34, bank + 4.28, -0.6, { scale: 0.87 });
      place('sack', wharf - 0.56, bank + 3.52, -0.6);
    }
    place('ship', side ? w + 5 : 0.4, side ? -1.75 : d + 5.8, -2.3,
      { rot: side ? -0.27 : 1.35, scale: 0.7, shade: 0.63 });
  }
  if (theme === 'oilworks') {
    place('ship', w + 6.5, 0, -2.48, { rot: -0.2, scale: 0.74, shade: 0.6 });
    place('ship', -0.7, d + 6.3, -2.33, { rot: 1.22, scale: 0.76, shade: 0.66 });
  }
  place('skiff', w + 4.5, d - 2, -1.86, { rot: -0.5, scale: 1.3, shade: 0.54 });
}

function oldTown(place: Place, rng: Rng, level: LevelDef) {
  const { w, d } = level.size;
  const gate = level.exits.find(exit => exit.rect.z === 0)?.rect;
  const cx = gate ? gate.x + gate.w / 2 : w / 2;
  place('plinth', w / 2 - 10, -9, -2.2, { size: [w + 20, 2.16, 18] });
  place('plinth', -9, d / 2, -2.2, { size: [18, 2.16, d] });
  place('arch', cx, -0.46, 0, { size: [4.6, 4.2, 1.12] });
  place('stoneTrim', cx, 0.22, 0, { size: [3.15, 3.24, 0.56] });
  place('ledge', cx, -0.57, 4.18, { size: [4.86, 0.39, 1.36] });
  place('stairs', cx, -3.08, -0.02, { size: [4.4, 2.72, 4.5] });
  for (const dx of [-1.73, 1.73]) place('banner', cx + dx, 0.27, 0.84, { scale: 0.92 });
  const frontage = (from: number, to: number, west: boolean) => {
    const count = Math.max(1, Math.round((to - from) / 5.1));
    const span = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const at = from + i * span;
      const depth = rng.range(3.6, 5.1);
      const r = west ? { x: -depth, z: at, w: depth, d: span } : { x: at, z: -depth, w: span, d: depth };
      const dome = i === 0 && (west || from > 0);
      house(place, rng, r, 0, rng.pick([3.42, 4.1, 6.22, 7.1]), dome);
    }
  };
  frontage(-4, cx - 2.3, false);
  frontage(cx + 2.3, w, false);
  frontage(0, d, true);
  for (const west of [true, false]) {
    for (let i = -1; i < (west ? d : w) / 4; i++) {
      const at = i * 4 + 1.96;
      const h = rng.range(5.3, 11);
      const x = west ? -7.1 : at, z = west ? at : -7.5;
      place('tower', x, z, 0, { size: [4.05, h, 4.04], shade: 0.62 });
      place(i % 3 ? 'hip' : 'turret', x, z, h, { size: [4.4, 2.5, 4.4], shade: 0.66 });
      if (i % 2) place('cypress', x + (west ? 2.25 : -1.72), z + (west ? -2.1 : 2.3), 0,
        { size: [1.5, rng.range(6, 9), 1.5] });
    }
  }
  // The guild mains run along the seaward faces, on either side of the open gate.
  for (const [a, b] of [[0, cx - 2.18], [cx + 2.18, w]] as const) {
    pipe(place, a, 0.13, 0.28, b - a, quarter);
  }
  pipe(place, 0.13, 0, 0.28, d, 0);
}

function pipe(place: Place, x: number, z: number, y: number, length: number, rot: number, line?: string) {
  const count = Math.max(1, Math.round(length / 1.65));
  const step = length / count;
  for (let i = 0; i < count; i++) {
    place('pipe', x + i * step * Math.sin(rot), z + i * step * Math.cos(rot), y,
      { size: [0.106, step + 0.005, 0.115], rot, tilt: quarter, line });
    const at = i * step + 0.09;
    place('pipe', x + at * Math.sin(rot), z + at * Math.cos(rot), y,
      { size: [0.21, 0.105, 0.19], rot, tilt: quarter, shade: 1.95 });
  }
}

export function fixtureFor(type: string) {
  return Object.hasOwn(fixtures, type) ? fixtures[type as keyof typeof fixtures] : fixtures['street-lamp'];
}

function lights(place: Place, level: ShiftRoom) {
  const hook = level.serviceHook;
  if (hook) {
    const target = level.lamps.find(l => l.id === hook.lampId)!;
    const { x, z } = hook.pos;
    const side = x > level.size.w * 0.65 ? -1 : 1;
    const offset = fixtureFor(target.type).type === 'post' ? side : 0;
    place('hook', x + offset - 0.57 * side, z, 0, { rot: -side * quarter });
    pipe(place, x + offset, Math.min(z, target.pos.z), 0.1, Math.abs(target.pos.z - z), 0, target.id);
    place('pipe', x + offset, z, 0, { size: [0.24, 0.43, 0.24], line: target.id });
  }
  for (const { pos, type, id, rope } of level.lamps) {
    const fixture = fixtureFor(type);
    const post = fixture.type === 'post';
    // Face across the patrol so a keeper approaching from the north can stand under the lantern.
    const side = pos.x > level.size.w * 0.65 ? -1 : 1;
    const x = post ? pos.x + side : pos.x, z = pos.z;
    const gate = Math.abs(x - level.size.w * 0.5) < 2.3;
    const southEast = level.theme === 'oilworks' && x > level.size.w / 2 && z > level.size.d / 2;
    const alongX = x < z;
    if (level.theme === 'saltworks') {
      // Short local feeds terminate at the bed, avoiding any changes of elevation.
      const length = Math.min(1.95, Math.max(0.42, z - 0.25));
      pipe(place, x, z - length, 0.035, length, 0, id);
      place('pipe', x, z - length, 0, { size: [0.24, 0.38, 0.24], line: id });
    } else if (gate || southEast) {
      const bend = Math.min(level.size.w - 0.4, x + 2.55);
      pipe(place, bend, 0.13, 0.013, z - 0.13, 0, id);
      pipe(place, x, z, 0.013, bend - x, quarter, id);
      place('pipe', bend, 0.13, 0, { size: [0.2, 0.38, 0.2], line: id });
    } else {
      const a = alongX ? 0.13 : x, b = alongX ? z : 0.13;
      pipe(place, a, b, 0.013, (alongX ? x : z) - 0.13, alongX ? quarter : 0, id);
      place('pipe', a, b, 0, { size: [0.2, 0.38, 0.2], line: id });
    }
    if (rope) {
      // On the pole itself (it stands 0.43 m off the lantern), a touch towards the camera.
      place('rope', post ? pos.x + 0.433 * side + 0.09 : x, z + 0.12, 1.3,
        { tilt: quarter, rot: -side * quarter, scale: 0.46, node: 'rope/' + id });
    }
    if (post) {
      const rot = -side * quarter;
      place('lamp', pos.x + 0.433 * side, z, 0, { rot });
      place('lampGlass', pos.x + 0.433 * side, z, 0, { line: id, rot });
    } else {
      const bowl = fixture.type === 'bowl';
      const y = fixture.height - 0.33;
      place(bowl ? 'column' : 'pier', x, z, 0, {
        size: bowl ? [0.73, y, 0.73] : [0.49, y, 0.49],
      });
      if (bowl) place('basket', x, z, y - 0.12);
      place('lantern', x, z, y);
      place('lanternGlass', x, z, y, { line: id });
    }
  }
}

export function district(level: LevelDef) {
  const rng = createRng([...level.id].reduce((n, c) => 31 * n + c.charCodeAt(0) | 0, 7));
  const pieces: Piece[] = [];
  const absolute: Place = (asset, x, z, y, opts) => { pieces.push({ asset, x, z, y, ...opts }); };
  const place: Place = level.terrain ? (asset, x, z, y, opts) => {
    const piece = { asset, x, z, y, ...opts };
    seat(level, piece);
    pieces.push(piece);
  } : absolute;
  floor(place, rng, level);
  if (level.theme === 'saltworks') saltBanks(absolute, rng, level);
  else if (['foundry', 'cistern', 'workshop', 'garden', 'theatre'].includes(level.theme)) precinct(absolute, level);
  else {
    waterfront(absolute, rng, level);
    oldTown(absolute, rng, level);
  }
  // A shortcut's gate is drawn whether or not it still stands, its doors by name so that they can open.
  const shut = new Set(level.blockers);
  for (const b of [...level.blockers, ...(level.shortcuts ?? []).map(s => s.gate).filter(g => !shut.has(g))]) {
    if (!b.skin) continue;
    const fill = skins[b.skin];
    if (!fill) throw new Error('Unknown skin ' + b.skin);
    const gate = level.shortcuts?.find(s => s.gate === b);
    let leaf = 0;
    const into: Place = !gate ? place : (asset, x, z, y, opts) =>
      place(asset, x, z, y, asset === 'shutterDoor' ? { ...opts, node: `gate/${gate.id}/${leaf++}` } : opts);
    fill(into, rng, b.rect, b.height);
  }
  for (const { asset, pos, y = 0, rot, scale } of level.props) {
    if (!isAsset(asset)) throw new Error('Unknown asset ' + asset);
    place(asset, pos.x, pos.z, y, { rot, scale });
  }
  for (const { pos } of level.secrets ?? []) {
    place('scroll', pos.x, pos.z, 0.012, { rot: rng.range(0, Math.PI), size: [0.65, 0.14, 0.18] });
  }
  apparatus(place, level);
  lights(place, level);
  for (const p of pieces) {
    if (p.asset === 'skiff' || p.asset === 'ship' || p.asset === 'jetty' || p.asset === 'dam') {
      p.shade = (p.shade ?? 1) * 0.34;
    }
    if ((p.z > level.size.d || p.x > level.size.w) && ['tun', 'cask', 'box', 'stack', 'sack', 'rope'].includes(p.asset)) {
      p.shade = (p.shade ?? 1) * 0.47;
    }
    if (p.asset === 'pipe' && p.line) {
      const lamp = level.lamps.find(l => l.id === p.line)!;
      if (Math.hypot(p.x - lamp.pos.x, p.z - lamp.pos.z) > 2.35) delete p.line;
    }
  }
  return pieces;
}
