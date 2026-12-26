import { createRng, type Rng } from '../../core/rng';
import type { LevelDef } from '../../sim/contracts/level';
import type { AssetKey } from './manifest';
import type { Piece, Place } from './skins';

const turn = Math.PI / 2;

// Local coordinates along a wall and out from its face. The north and west walls face the camera.
function elevation(place: Place, west: boolean, edge = 0) {
  return (asset: AssetKey, at: number, out: number, y: number, size: [number, number, number],
    shade = 1, options: Partial<Pick<Piece, 'tint' | 'tilt' | 'rot'>> = {}) => {
    place(asset, west ? edge + out : at, west ? at : edge + out, y,
      { size, shade, ...options, rot: (west ? turn : 0) + (options.rot ?? 0) });
  };
}
type Face = ReturnType<typeof elevation>;

function stack(face: Face, at: number, out: number, y: number, h: number) {
  face('flue', at, out, y - 0.32, [1.85, h * 0.6, 1.85], 0.87);
  face('chimney', at, out, y + h * 0.6 - 0.42, [1.03, h * 0.4 + 0.42, 1.03], 1.15);
}

function corner(face: Face, rng: Rng, forge: boolean, theatre: boolean) {
  // Turn the facade at the end of each street. The two ends are visible even at the entry zoom.
  face('lattice', -2.63, 0, 0, [4.96, 3.56, 0.32], 0.98);
  face('ledge', -2.63, 0, 3.49, [5.28, 0.26, 0.52]);
  for (const i of [0, 1, 2]) {
    const at = -7.55 - i * 4.87, height = rng.range(2.6, 5.3);
    face('tower', at, -3.4, -0.36, [4.72, height, 5.3], 0.73);
    face(forge ? 'lattice' : 'plaster', at, -0.79, 0, [4.71, height, 0.36], 0.79);
    face('window', at, -0.97, height * 0.51, [2.6, 1, height * 0.56], 1, { tilt: turn });
    face(i === 1 ? 'turret' : 'hip', at, -3.3, height - 0.06, [4.96, i ? 2.11 : 1.68, 5.95], 0.84);
    if (forge) stack(face, at + 0.6, -2.81, height + 0.84, 4.4 - i);
    else {
      for (const dx of [-1.9, -0.52, 0.71]) {
        face('cypress', at + dx, 0.18, -0.64, [1.33, rng.range(4.66, 7.86), 1.33], 1.42);
      }
    }
  }
  if (!forge) {
    face('plinth', -9.1, 1.59, -6.45, [18.2, 6.08, 3.24], 0.49);
    face('rail', -9.1, 3.14, -0.44, [18.2, 1.27, 0.24], 1.28);
    if (theatre) face('valance', -2.63, 0.27, 0.07, [3.2, 3.53, 0.2], 1.37, { tint: 0xf55453 });
    else for (const at of [-3.95, -2.6, -1.25]) face('cypress', at, 1.36, -0.47, [1.4, 3.12 - at * 0.54, 1.45], 1.68);
  }
}

// Low pitched roofs descend below the palace parapet. The foundry has a level bank across the channel.
function town(face: Face, rng: Rng, length: number, forge: boolean) {
  const edge = forge ? 5.4 : 3.83;
  face('plinth', length / 2, edge + 11, -11, [length + 43, forge ? 9.8 : 5.5, 22], 0.34);
  const roofs = ['hip', 'turret', 'hip', 'tiles', 'turret', 'tiles'] as const;
  for (let i = 0, start = -18; start < length + 6; i++) {
    const span = forge ? rng.range(4.6, 7.2) : rng.range(3.43, 4.87);
    const at = start + span / 2, out = edge + (forge ? rng.range(3.56, 4.68) : rng.range(2.41, 3.0));
    const y = forge ? rng.range(-0.35, 0.82) : rng.range(-3.42, -2.25);
    const roof = roofs[i % roofs.length]!;
    face(i % 3 ? 'plinth' : 'tower', at, out, -6, [span - 0.3, y + 6, forge ? 5.6 : 4.39], 0.46);
    if (!forge || i % 2) {
      const side = at + span / 2 - 0.14;
      face('plaster', side, out, y - 2.5, [3.3, 2.5, 0.24], 0.85, { rot: turn });
      face('window', side - 0.06, out, y - 1.04, [1.2, 1, 1.23], 1, { tilt: turn, rot: turn });
    }
    face(roof, at, out, y - 0.04, [span, rng.range(1.4, 2.6), forge ? 6.1 : 4.77], rng.range(0.55, 0.98));
    if (forge && i % 3 !== 1) stack(face, at - 1.2, out + 0.65, y + 0.84, rng.range(2.3, 4));
    if (!forge && i % 2) face('cypress', start, out - 1.87, -5.45, [1.25, 5.58, 1.25], 1.24);
    start += span;
  }
  // A second row fills the bottom corners as the camera follows the player.
  for (let i = 0; i < 6; i++) {
    const at = -11 + i * 6.5, y = rng.range(-0.5, 2.3);
    face('tower', at, 14, -6, [6.4, 6 + y, 6.2], 0.36);
    face(roofs[(i + 2) % roofs.length]!, at, 14, y, [6.6, 2.5, 6.5], 0.52);
  }
}

function backWall(face: Face, rng: Rng, a: number, b: number, level: LevelDef, west: boolean) {
  const forge = level.theme === 'foundry', stage = level.theme === 'theatre';
  const count = Math.max(1, Math.round((b - a) / 4.6)), span = (b - a) / count;
  for (let i = 0; i < count; i++) {
    const at = a + (i + 0.5) * span;
    const type = (i + (west ? 1 : 0) + (level.id === 'dokum-oluk' || level.theme === 'workshop' ? 2 : 0)) % 4;
    const height = forge ? (type === 1 ? 4.95 : 3.68) : 4.1;
    const roof = (['tiles', 'hip', 'turret', 'hip'] as const)[type]!;
    const bay = forge ? (['lattice', 'shutterDoor', 'plaster', 'lattice'] as const)[type]!
      : (type === 1 ? 'plaster' : 'colonnade');
    face(bay, at, -0.45, 0, [span, height, 0.89], forge ? 0.93 : 1.32);
    if (forge && bay === 'plaster') face('grille', at, 0.04, 0.81, [span * 0.57, 2.39, 0.18], 0.82);
    face('ledge', at, -0.41, height - 0.12, [span, 0.3, 1.35], 1.16);
    face('plinth', at, -3.15, -0.24, [span, height + 0.24, 4.2], 0.32);
    if (forge) {
      face(type === 2 ? 'tiles' : roof, at, -2.49, height, [span + 0.08, 1.85, 5.55], 1.03);
      if (type === 0 || type === 1) stack(face, at - 0.68, -2.5, height + 0.84, rng.range(3.2, 5.6));
      if (bay !== 'shutterDoor') face('window', at, -0.95, height * 0.49, [span * 0.66, 1, 2.24], 1, { tilt: turn });
      else face('awning', at, 0.23, 3.23, [1.21, 0.92, span], 1, { rot: turn });
      if (level.id === 'canhane') {
        if (type === 0 || type === 2) {
          face('valance', at, 0.12, 0.71, [span * 0.66, 2.93, 0.23], 1.7);
          face('fringe', at, 0.07, 0.31, [span * 0.64, 1.35, 0.21], 1.31);
        }
        face('timber', at - span / 2, 0, 0, [0.45, height + 0.5, 0.45], 1.34);
        face('timber', at - span / 2, 0.16, height - 0.41, [0.32, span, 0.32], 1.6,
          { rot: west ? -turn : turn, tilt: turn });
        if (bay === 'shutterDoor') {
          face('rack', at, 0.09, 1.13, [span * 0.71, 1.34, 0.47], 1.84);
          face('chain', at - 0.54, 0.32, 1.85, [1.24, 0.25, 1.55], 1.48, { tilt: turn });
        }
      }
    } else {
      face(roof, at, -2.4, 4.24, [span, type === 2 ? 2.52 : 1.64, 5.26], 1.18);
      face('fluted', at - span / 2 + 0.14, -0.18, 0, [0.46, 4.08, 0.55], 1.2);
      if (type === 1) {
        face('grille', at, 0.08, 1.1, [span * 0.57, 2.34, 0.19], 0.68);
        face('window', at, -0.94, 2.32, [span * 0.55, 1, 2.2], 1, { tilt: turn });
      } else if (level.theme === 'garden') {
        face('vine', at, 0.06, 1.63, [span * 0.93, 2.45, 0.28], 1.45);
        face('cypress', at, 0.04, 0, [1.38, 4.72, 1.55], 1.45);
      } else {
        face(stage ? 'valance' : 'woven', at, 0.06, 0.42, [span * 0.71, 3.52, 0.24], 0.97,
          { tint: stage ? 0xf55453 : type === 2 ? 0x6acbbf : 0xffffff });
        if (stage) face('fringe', at, 0.22, 3.02, [span * 0.84, 0.98, 0.24], 1.45);
      }
    }
  }
}

function hearth(face: Face, at: number) {
  // Recessed arch, jambs and two beds of coals. All luminous faces are behind the wall.
  face('arch', at, -0.62, 0, [8.15, 5.58, 1.22], 1.35, { tint: 0xffb08a });
  face('stoneTrim', at, -0.06, 0, [6.23, 4.41, 0.78], 1.88, { tint: 0xff9c65 });
  face('ember', at, -1.41, 0.12, [5.69, 4.64, 0.21], 2.7, { tint: 0xed4b22 });
  face('coals', at, -0.85, 0.16, [5.32, 2.12, 0.96], 5.2, { tint: 0xff9945 });
  face('coals', at - 0.53, -0.38, 0.18, [3.3, 1.12, 0.61], 6.42, { tint: 0xffbd69 });
  face('debris', at, -0.22, 0.21, [4.9, 0.72, 0.49], 3.4, { tint: 0xff602c });
  face('ledge', at, -0.38, 0, [6.8, 0.4, 0.81], 1.6);
  face('plinth', at, -3.48, 0, [8.1, 5.53, 4.12], 0.53);
  face('ledge', at, -2.46, 5.39, [8.56, 0.48, 5.6], 1.12);
  face('flue', at, -2.45, 5.84, [6.9, 3.54, 4.55]);
  for (const offset of [-2.1, 0, 2.1]) stack(face, at + offset, -2.44, 8.35, offset ? 2.4 : 3.6);
}

function artery(face: Face, d: number) {
  // One copper main, collared at each joint, with a return line and two valve wheels.
  for (const [height, diameter] of [[2.61, 0.86], [1.72, 0.36]] as const) {
    face('copper', 0.42, -0.16, height, [diameter, d - 0.84, diameter], 3.25, { tilt: turn, rot: -turn });
    for (let at = 0.45; at < d - 0.35; at += 2.35) {
      face('copper', at, -0.15, height, [diameter + 0.23, 0.26, diameter + 0.23], 1.35,
        { tilt: turn, rot: -turn, tint: 0x91d4e6 });
    }
  }
  for (const at of [d * 0.31, d * 0.75]) {
    face('copper', at, -0.12, 0, [0.83, 3.67, 0.86], 2.62);
    face('paddles', at, 0.41, 1.74, [0.45, 1.77, 1.77], 2.4, { rot: -turn });
  }
}

function channel(face: Face, length: number, yard: boolean, west: boolean) {
  face('ledge', length / 2, 0, -0.19, [length, 0.32, 0.46], 0.97);
  for (let at = 0.42; at <= length; at += 4.68) {
    face('pier', at, 0.05, -2.65, [0.68, 2.83, 0.73], 0.82);
  }
  face('copper', 0, 0.26, -0.92, [0.38, length, 0.38], 1.25, { rot: west ? -turn : turn, tilt: turn });
  if (yard) {
    const at = 4.31;
    face('mill', at, 2.44, -2.9, [2.35, 5.82, 5.82], 2.18, { rot: turn });
    face('timber', at, 0, 0.03, [0.49, 4.55, 0.49], 1.45, { tilt: turn });
    for (const sign of [-1, 1]) {
      face('timber', at + sign * 1.33, 4.21, -2.65, [0.62, 3.13, 0.62], 1.46);
    }
    face('timber', at - 1.95, 4.21, -0.48, [0.46, 3.9, 0.51], 1.68, { tilt: turn, rot: turn });
  }
}

function terrace(face: Face, length: number, theatre: boolean, west: boolean) {
  face('plinth', length / 2, 1.82, -5.7, [length + 0.1, 4.94, 3.71], 0.76);
  face('ledge', length / 2, 0, -0.23, [length, 0.36, 0.41]);
  face('ledge', length / 2, 3.48, -0.85, [length, 0.51, 0.61], 0.92);
  for (const at of [0.16, length * 0.4, length * 0.6, length - 0.16]) {
    face('fluted', at, 3.49, -5.61, [0.71, 5.51, 0.73], 0.8);
  }
  if (theatre && west) face('rail', length / 2, 3.36, -0.76, [length, 1.03, 0.36], 1.3);
  if (theatre && !west) {
    face('runner', length / 2, 1.73, -0.73, [3.45, 0.11, 3.26], 0.56);
  }
  for (let i = 0; i < 5; i++) {
    const at = (i + 0.5) * length / 5;
    if (theatre && west) {
      if (i % 2 === 0) face('cypress', at, 2.41, -0.87, [1.26, 3.38, 1.29], 1.31);
    } else if (theatre) {
      if (i === 2) continue;
      face('floor/wood', at, 2.52, -0.76, [length / 5, 0.3, 1.67], 0.67);
      for (const row of [0, 1]) {
        face('seat', at, 0.96 + row * 1.51, -0.76 + row * 0.3, [3.56, 0.74, 0.86], 1.6, { rot: Math.PI });
      }
    } else if (i === 2) {
      face('rail', at, 3.2, -0.76, [length / 5, 0.99, 0.26]);
    } else {
      face('hedge', at, 1.65, -0.8, [1.92, 0.87, length / 5], 0.96, { rot: turn });
      for (const dx of [-0.93, 0.88]) {
        face('cypress', at + dx, 2.51, -1.13, [1.32, dx < 0 ? 3.95 : 3.26, 1.36], 1.42);
      }
    }
  }
}

export function courtyards(place: Place, level: LevelDef, gate: number) {
  const { w, d } = level.size;
  const forge = level.theme === 'foundry';
  const rng = createRng(w * 31 + d);
  if (forge) place('sea', w / 2, d / 2, -2.24, { size: [115, 1, 115] });
  else place('plinth', w / 2, d / 2, -10, { size: [115, 0.5, 115], shade: 0.16 });
  place('plinth', w / 2 - 9, d / 2 - 9, -6.5, { size: [w + 18, 6.32, d + 18], shade: 0.29 });
  for (const west of [true, false]) {
    const recess = west && level.theme === 'theatre' ? 1.16 : 0;
    const face = elevation(place, west, -recess), length = west ? d : w;
    if (recess) face('ledge', d / 2, recess / 2, -0.21, [d, 0.25, recess]);
    const front = elevation(place, west, west ? w : d);
    // Continue the neighbourhood behind the north and west rooflines, leaving the gate stair clear.
    for (let i = 0; i < 4; i++) {
      const at = length - 8.8 - i * 5.62;
      const h = i === 1 ? 2.52 : 3.41;
      face('plinth', at, -9.64, -0.23, [5.47, h, 6.16], 0.39);
      face(i % 2 ? 'hip' : 'turret', at, -9.64, h - 0.24, [5.67, 2.11, 6.45], 0.67);
      if (forge && i % 2) stack(face, at - 0.84, -9.1, h + 0.63, 3.29);
      if (!forge) face('cypress', at - 1.74, -6.19, -0.32, [1.36, 5.86, 1.41], 1.29);
    }
    corner(front, rng, forge, level.theme === 'theatre');
    town(front, rng, length, forge);
    if (forge) channel(front, length, !west && level.id === 'dokum-avlu', west);
    else terrace(front, length, level.theme === 'theatre', west);
    if (!west) {
      backWall(face, rng, -5, gate - 2.22, level, west);
      backWall(face, rng, gate + 2.22, length, level, west);
    } else if (level.id === 'dokum-potahane') {
      backWall(face, rng, 0, d - 8.14, level, true);
      hearth(face, d - 4.07);
    } else {
      backWall(face, rng, 0, length, level, true);
      if (level.id === 'dokum-oluk') artery(face, d);
    }
  }
}

export function playhouse(place: Place) {
  place('ledge', 12, 9, 3.38, { size: [13.5, 0.22, 0.34] });
  for (const at of [6.8, 9.4, 12, 14.6, 17.2]) {
    place('fringe', at, 9.17, 2.65, { size: [2.61, 1.14, 0.19], shade: 2.05 });
    place('valance', at, 9.3, 3.04, { size: [2.64, 1.04, 0.21], shade: 2.15 });
    for (const dx of [-1.14, 0, 1.14]) {
      place('woven', at + dx, 9.34, 2.61, { size: [0.16, 0.67, 0.12], shade: 2.55, tint: 0xffd384 });
    }
  }
  // Racks stand beyond the two side lines. Keep the four passages around the screen clear.
  for (const x of [-0.57, 25.02]) {
    for (const z of [5.2, 12.75]) {
      place('workbench', x, z, x > 24 ? -0.76 : 0, { size: [3.5, x > 24 ? 1.45 : 0.69, 1.09], rot: turn, shade: 1.32 });
      for (const offset of [-1.42, 1.42]) {
        place('timber', x, z + offset, 0.6, { size: [0.16, 2.78, 0.16] });
      }
      place('timber', x, z - 1.67, 3.27, { size: [0.18, 3.34, 0.19], tilt: turn, shade: 1.6 });
      for (const offset of [-0.68, 0.68]) {
        place('dummy', x, z + offset, 1.22, { rot: turn + offset * 0.34, size: [1.17, 1.95, 0.52],
          shade: 3.18, tint: offset < 0 ? 0xffcf9c : 0x7ed9e3 });
      }
    }
  }
}
