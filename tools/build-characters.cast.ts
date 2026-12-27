/**
 * Who is who: every shipped character as parts of the CC0 packs. Silhouette first — from the game
 * camera a body is told apart by its outline, not its paint.
 */
import type { Bands } from './build-characters.mesh';
import { GUARD, HAYALI, HERO, IRON, LAMPLIGHTER, LAMPLIGHTER_HOOD, LANTERN, RANGER, SHOD, tinted, type Swatches, VEIL, WOOD } from './build-characters.palette';

export const ADVENTURERS = 'references/karakterler/kaykit-adventurers-2.0';
export const HALLOWEEN =
  '.downloads/deepseek-research/kaykit/KayKit-Halloween-Bits-1.0/KayKit-Halloween-Bits-1.0-main/addons/kaykit_halloween_bits/Assets/gltf';

/** A weapon under a hand joint; `turn` (quaternion) and `shift` fix how it sits in this clip set. */
export interface Prop {
  name: string;
  file: string;
  joint: 'handslot.r' | 'handslot.l' | 'head';
  turn?: [number, number, number, number];
  shift?: [number, number, number];
  scale?: [number, number, number];
  /** Source folder; the adventurers' weapon folder by default. */
  dir?: string;
  /** Source swatches, when not the wearer's. */
  swatches?: Swatches;
  /** The source is a lantern: its glass becomes a glowing primitive. */
  glass?: boolean;
  /** Triangles whose corners all match are cut out of the prop (source units). */
  cut?: (x: number, y: number, z: number) => boolean;
  /** One matching corner is enough to cut a triangle. */
  cutAny?: boolean;
  /** A downloaded model instead of a pack file: thinned out and painted one colour. */
  mint?: { url: string; keep: number; colour: number; bands?: Bands };
}

export interface Donor {
  source: string;
  meshes: string[];
  swatches: Swatches;
}

export interface CharacterSpec {
  id: string;
  source: string;
  swatches: Swatches;
  /** Mesh nodes of the source that are left out. */
  drop?: string[];
  props: Prop[];
  /** Skinned meshes borrowed from other characters of the same rig. */
  donors?: Donor[];
  /** Moves vertices of the bind pose, for meshes whose node name matches. */
  reshape?: { mesh: RegExp; move: (p: [number, number, number]) => void }[];
}

const H = Math.SQRT1_2;

/** The brace of the Halloween lamp post: the lamp lighter keeps the arm but not the brace. */
const brace = (_x: number, y: number, z: number): boolean => y > 2.25 && y < 3.1 && z > 0.005;
/** Everything that sticks out of the post (lamp arm and brace): what a plain staff has none of. */
const arm = (_x: number, _y: number, z: number): boolean => z > 0.25;
/** Height of that post in its own units. */
const POST = 3.3;

/** One straight length of the post: a shaft, a rod, a string. `from`/`to` are along the hand's +y. */
const stick = (name: string, width: number, from: number, to: number, swatches: Swatches, joint: Prop['joint'] = 'handslot.r'): Prop => ({
  name,
  file: 'post',
  dir: HALLOWEEN,
  swatches,
  joint,
  scale: [width, (to - from) / POST, width],
  shift: [0, from, 0],
  cut: arm,
  cutAny: true,
});

/** A staff of `length` model units held `grip` above its butt: wooden shaft, iron ferrules. */
const ironShod = (length: number, grip: number): Prop[] => [
  stick('staff', 0.26, -grip, length - grip, WOOD),
  stick('staffButt', 0.42, -grip, 0.2 - grip, SHOD),
  stick('staffHead', 0.42, length - 0.16 - grip, length - grip, SHOD),
];

/** A puppeteer's rod: the stick, a crossbar at its head and two strings hanging from the bar. */
function rod(side: 'l' | 'r', top: number): Prop[] {
  const joint = `handslot.${side}` as const;
  const bar: Prop = { ...stick(`bar${side}`, 0.2, 0, 0.9, WOOD, joint), turn: [0, 0, -H, H], shift: [-0.45, top, 0] };
  const string = (n: number, x: number): Prop => ({ ...stick(`string${side}${n}`, 0.05, top - 1.15, top, SHOD, joint), shift: [x, top - 1.15, 0] });
  return [stick(`rod${side}`, 0.18, -0.35, top, WOOD, joint), bar, string(0, -0.4), string(1, 0.4)];
}

const BELL = 'https://cdn.mint.gg/owned-artifacts/22b49f4835243b60d678cb104e7cbba4aee2cb4b79de26661f2ac9401f30f30e';
const SLEDGE = 'https://cdn.mint.gg/owned-artifacts/beaed47d93b89751f5e36a357cb07290d4c7fe8309949480ab8666650c0c19ca';

/** A soft gathered crown, pressed low into a stage master's cap. */
const TOQUE = 'https://cdn.mint.gg/owned-artifacts/a92fb53bd6be755c5d13d58cfbb51adc8c822957840b47ccaa4b0d5c548a4e57';

const skin = (prefix: string, parts: readonly string[]): string[] => parts.map((p) => `${prefix}_${p}`);

/** Fatter about the body's own axis: the armoured man takes up the doorway. */
const widen =
  (x: number, z: number) =>
  (p: [number, number, number]): void => {
    p[0] *= x;
    p[2] *= z;
  };

const DUSK = tinted(0x8d8a72);
const IRONCLAD = tinted(0x77797a);
const SMOCK = tinted(0xc0a47c);
/** Fur all over: no skin swatch survives. */
const PELT: Swatches = { '*': [0x55443a, 0x55443a] };
const BRONZE = tinted(0x9c8450);
const BLINDFOLD: Swatches = { ...tinted(0x8c3b2e), '0,1': [0x8c3b2e, 0x4a1c14] };

export const CHARACTERS: CharacterSpec[] = [
  {
    id: 'hero',
    source: 'Rogue_Hooded',
    swatches: HERO,
    props: [
      { name: 'dagger', file: 'dagger', joint: 'handslot.r' },
      // String towards the archer.
      { name: 'bow', file: 'bow_withString', joint: 'handslot.l', turn: [0, 1, 0, 0] },
      // Along the drawing arm, nock at the fingers.
      { name: 'arrow', file: 'arrow_bow', joint: 'handslot.r', turn: [-H, 0, 0, H], shift: [0, 0.55, 0] },
    ],
  },
  {
    id: 'bekci',
    source: 'Knight',
    swatches: GUARD,
    // The watchman's staff: a lamp post's iron thinned into a long shaft, shod at both ends.
    props: ironShod(2.75, 1),
  },
  {
    id: 'arbaletci',
    source: 'Ranger',
    swatches: RANGER,
    drop: ['Ranger_Body', 'Ranger_Quiver'],
    // The ranger's own body is half the triangle budget; the rogue's does the same job.
    donors: [{ source: 'Rogue', meshes: ['Rogue_Body'], swatches: RANGER }],
    // The stock lies along the hand's forward axis (+x in this rig).
    props: [{ name: 'crossbow', file: 'crossbow_2handed', joint: 'handslot.r', turn: [0, H, 0, H] }],
  },
  {
    id: 'kandilci',
    source: 'Mage',
    swatches: LAMPLIGHTER,
    // A lamplighter, not a wizard: an old hooded, masked head over the robe, and a lamp post's iron
    // (without its brace) for a hooked pole with a lantern on it.
    drop: ['Mage_Hat', 'Mage_Head'],
    donors: [{ source: 'Rogue_Hooded', meshes: ['RogueHooded_Head', 'RogueHooded_Mask'], swatches: LAMPLIGHTER_HOOD }],
    props: [
      // Grip about a third of the way up; thinned into an iron pole.
      { name: 'staff', file: 'post', dir: HALLOWEEN, swatches: IRON, joint: 'handslot.r', scale: [0.42, 0.66, 0.42], shift: [0, -0.85, 0], cut: brace },
      { name: 'staffLamp', file: 'lantern_hanging', dir: HALLOWEEN, swatches: LANTERN, joint: 'handslot.r', scale: [0.45, 0.45, 0.45], shift: [0, 1.17, 0.5], glass: true },
      // In the free hand only while one of the two throws winds up: the lantern, or the oil pot.
      { name: 'thrown', file: 'lantern_hanging', dir: HALLOWEEN, swatches: LANTERN, joint: 'handslot.l', scale: [0.55, 0.55, 0.55], shift: [0, 0.62, 0], glass: true },
      { name: 'pot', file: 'smokebomb', joint: 'handslot.l', scale: [1.2, 1.2, 1.2], swatches: IRON },
    ],
  },
  {
    // Bare head, long coat; the walking lantern in the off hand is drawn by the effects layer.
    id: 'fenerci',
    source: 'Rogue',
    swatches: DUSK,
    props: [{ name: 'dagger', file: 'dagger', joint: 'handslot.r' }],
  },
  {
    // A barbarian's trunk inside a knight's iron, widened, with a door of a shield.
    id: 'zirhli',
    source: 'Knight',
    swatches: IRONCLAD,
    drop: [...skin('Knight', ['Body', 'Cape', 'LegLeft', 'LegRight'])],
    donors: [{ source: 'Barbarian', meshes: skin('Barbarian', ['Body', 'LegLeft', 'LegRight']), swatches: IRONCLAD }],
    reshape: [
      { mesh: /Barbarian_Body/, move: widen(1.22, 1.25) },
      { mesh: /Barbarian_Leg/, move: widen(1.1, 1.15) },
    ],
    props: [
      { name: 'axe', file: 'axe_2handed', joint: 'handslot.r' },
      { name: 'shield', file: 'shield_square', joint: 'handslot.l', scale: [1.35, 1.25, 1.35] },
    ],
  },
  {
    // A bare-headed child in a smock with the hand bell.
    id: 'cirak',
    source: 'Mage',
    swatches: SMOCK,
    drop: skin('Mage', ['Hat', 'Head', 'Cape']),
    donors: [{ source: 'Rogue', meshes: ['Rogue_Head'], swatches: SMOCK }],
    props: [
      { name: 'bell', file: 'bell', joint: 'handslot.r', scale: [0.36, 0.36, 0.36], shift: [0, -0.28, 0], mint: { url: BELL, keep: 0.07, colour: 0xc89a45 } },
    ],
  },
  {
    // A shadow-play figure of a watchman: painted flat black at run time, held on rods.
    id: 'golge',
    source: 'Knight',
    swatches: GUARD,
    drop: ['Knight_Cape'],
    reshape: [{ mesh: /Knight_/, move: widen(1, 0.46) }],
    props: [
      { name: 'sword', file: 'sword_1handed', joint: 'handslot.r' },
      stick('rodr', 0.12, -1.15, 0, WOOD),
      stick('rodl', 0.12, -1.15, 0, WOOD, 'handslot.l'),
    ],
  },
  {
    // The winter thing: the bear's head on its own shoulders; its arms grow long at run time.
    id: 'karakoncolos',
    source: 'Barbarian',
    swatches: PELT,
    reshape: [{ mesh: /Barbarian_(Body|Arm)/, move: widen(1, 1.15) }],
    props: [],
  },
  {
    // Blind bell-founder: the mask pushed up over the eyes, and a sledge.
    id: 'canci',
    source: 'Barbarian',
    swatches: BRONZE,
    drop: ['Barbarian_BearHat'],
    donors: [{ source: 'Rogue_Hooded', meshes: ['RogueHooded_Mask'], swatches: BLINDFOLD }],
    reshape: [
      {
        mesh: /Mask/,
        move: (p) => {
          p[0] *= 1.07;
          p[1] += 0.27;
          p[2] *= 1.04;
        },
      },
      { mesh: /Barbarian_(Body|Arm)/, move: widen(1, 1.15) },
    ],
    props: [
      { name: 'sledge', file: 'sledge', joint: 'handslot.r', scale: [1.15, 0.95, 1.15], shift: [0, 0.55, 0], mint: { url: SLEDGE, keep: 0.08, colour: 0x45403a } },
    ],
  },
  {
    // The master as on his poster: a low gathered cap of off-white cloth on a crimson and gold band, the face veiled, a long crimson kaftan with
    // gold edges, and two long puppet rods that show over the curtain.
    id: 'hayali',
    source: 'Mage',
    swatches: HAYALI,
    drop: skin('Mage', ['Hat', 'Head']),
    donors: [
      { source: 'Rogue', meshes: ['Rogue_Head'], swatches: HAYALI },
      { source: 'Rogue_Hooded', meshes: ['RogueHooded_Mask'], swatches: VEIL },
    ],
    reshape: [
      {
        // The veil hangs past the chin.
        mesh: /Mask/,
        move: (p) => {
          p[0] *= 1.08;
          if (p[1] < 1.34) p[1] -= (1.34 - p[1]) * 1.1;
          p[2] *= 1.08;
        },
      },
      {
        // The cap's band is let out to the width of the head.
        mesh: /^Mesh$/,
        move: (p) => {
          if (p[1] > -0.2) return;
          p[0] *= 1.45;
          p[2] *= 1.45;
        },
      },
    ],
    props: [
      ...rod('r', 2.3),
      ...rod('l', 2.3),
      {
        name: 'cap',
        file: 'toque',
        joint: 'head',
        // Pressed flat: a little wider than the head, a bit over half as tall.
        scale: [0.66, 0.25, 0.66],
        // Set back off the brow, so veil and eyes stay in the open under it.
        turn: [-0.085, 0, 0, 0.996],
        shift: [0, 0.92, -0.1],
        mint: {
          url: TOQUE,
          keep: 0.07,
          colour: 0xd6ccb4,
          bands: [
            { to: 0.2, colour: 0xc89a45 },
            { to: 0.34, colour: 0x8c2a20 },
            { to: 0.4, colour: 0xc89a45 },
          ],
        },
      },
    ],
  },
];
