/**
 * Builds the shipped character assets from the CC0 packs in references/ (gitignored):
 * recoloured, prop-carrying, meshopt-compressed character GLBs, one shared animation GLB with only
 * the clips the game uses, and the measured clip data under content/animsets/data/.
 *
 *   npx vite-node tools/build-characters.ts
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { Document, NodeIO, type Node, type Scene } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { buildRig, measureStride, measureSwing, toClip } from './build-characters.analyze';
import { borrow, cutTriangles, splitGlass } from './build-characters.mesh';
import { GUARD, HERO, IRON, LAMPLIGHTER, LAMPLIGHTER_HOOD, LANTERN, RANGER, recolour, type Swatches } from './build-characters.palette';

const ADVENTURERS = 'references/karakterler/kaykit-adventurers-2.0';
const RIGS = 'references/animasyonlar/kaykit-character-animations-1.1/Rig_Medium/Rig_Medium_';
const HALLOWEEN =
  '.downloads/deepseek-research/kaykit/KayKit-Halloween-Bits-1.0/KayKit-Halloween-Bits-1.0-main/addons/kaykit_halloween_bits/Assets/gltf';
const OUT = 'assets/models/characters';
const DATA = 'src/content/animsets/data';

/** A weapon under a hand joint; `turn` (quaternion) and `shift` fix how it sits in this clip set. */
interface Prop {
  name: string;
  file: string;
  joint: 'handslot.r' | 'handslot.l';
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
}

const H = Math.SQRT1_2;

interface CharacterSpec {
  id: string;
  source: string;
  swatches: Swatches;
  /** Mesh nodes of the source that are left out. */
  drop?: string[];
  props: Prop[];
  /** Skinned meshes borrowed from another character of the same rig. */
  donor?: { source: string; meshes: string[]; swatches: Swatches };
}

const CHARACTERS: CharacterSpec[] = [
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
    props: [
      { name: 'sword', file: 'sword_1handed', joint: 'handslot.r' },
      { name: 'shield', file: 'shield_square', joint: 'handslot.l' },
    ],
  },
  {
    id: 'arbaletci',
    source: 'Ranger',
    swatches: RANGER,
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
    donor: { source: 'Rogue_Hooded', meshes: ['RogueHooded_Head', 'RogueHooded_Mask'], swatches: LAMPLIGHTER_HOOD },
    props: [
      // Grip about a third of the way up; thinned into an iron pole.
      { name: 'staff', file: 'post', dir: HALLOWEEN, swatches: IRON, joint: 'handslot.r', scale: [0.42, 0.66, 0.42], shift: [0, -0.85, 0], cut: (_x, y, z) => y > 2.25 && y < 3.1 && z > 0.005 },
      { name: 'staffLamp', file: 'lantern_hanging', dir: HALLOWEEN, swatches: LANTERN, joint: 'handslot.r', scale: [0.45, 0.45, 0.45], shift: [0, 1.17, 0.5], glass: true },
    ],
  },
];

/** Clips by source file. Only these ship. */
const CLIPS: Record<string, string[]> = {
  General: ['Idle_A', 'Idle_B', 'Death_A', 'Death_B', 'Hit_A', 'Hit_B', 'Interact', 'Use_Item', 'Throw', 'PickUp'],
  CombatMelee: [
    'Melee_1H_Attack_Slice_Diagonal',
    'Melee_1H_Attack_Slice_Horizontal',
    'Melee_1H_Attack_Stab',
    'Melee_1H_Attack_Chop',
    'Melee_1H_Attack_Jump_Chop',
    'Melee_2H_Attack_Chop',
    'Melee_2H_Attack_Slice',
    'Melee_2H_Attack_Spin',
    'Melee_2H_Attack_Stab',
    'Melee_2H_Idle',
    'Melee_Blocking',
    'Melee_Block_Hit',
  ],
  CombatRanged: [
    'Ranged_Bow_Draw',
    'Ranged_Bow_Aiming_Idle',
    'Ranged_Bow_Release',
    'Ranged_2H_Aiming',
    'Ranged_2H_Shoot',
    'Ranged_2H_Reload',
    'Ranged_Magic_Raise',
    'Ranged_Magic_Shoot',
    'Ranged_Magic_Spellcasting',
    'Ranged_Magic_Summon',
  ],
  MovementAdvanced: ['Crouching', 'Sneaking', 'Dodge_Forward', 'Dodge_Backward', 'Walking_Backwards'],
  MovementBasic: ['Walking_A', 'Walking_B', 'Walking_C', 'Running_A', 'Running_B'],
  Special: ['Skeletons_Taunt'],
  Tools: ['Holding_A'],
};

const LOCOMOTION = ['Walking_A', 'Walking_B', 'Walking_C', 'Running_A', 'Running_B', 'Crouching', 'Sneaking'];
const SWINGS = /^(Melee_|Ranged_Magic_Shoot|Ranged_2H_Shoot|Ranged_Bow_Release|Throw)/;

async function createIo(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

const nodeNamed = (document: Document, name: string): Node => {
  const node = document.getRoot().listNodes().find((n) => n.getName() === name);
  if (!node) throw new Error(`node "${name}" not found`);
  return node;
};

async function repaint(document: Document, swatches: Swatches): Promise<void> {
  for (const texture of document.getRoot().listTextures()) {
    const image = texture.getImage();
    if (image) texture.setImage(await recolour(image, swatches)).setMimeType('image/png');
  }
}

/** Copies a prop's mesh under `joint`, wrapped in a node the renderer may move and hide. */
function attach(document: Document, source: Document, spec: Prop, joint: Node): void {
  const before = new Set<Scene>(document.getRoot().listScenes());
  mergeDocuments(document, source);
  const wrapper = document.createNode(`prop_${spec.name}`);
  if (spec.turn) wrapper.setRotation(spec.turn);
  if (spec.shift) wrapper.setTranslation(spec.shift);
  if (spec.scale) wrapper.setScale(spec.scale);
  joint.addChild(wrapper);
  for (const scene of document.getRoot().listScenes()) {
    if (before.has(scene)) continue;
    for (const child of scene.listChildren()) wrapper.addChild(child);
    scene.dispose();
  }
}

async function buildCharacter(io: NodeIO, spec: CharacterSpec): Promise<void> {
  const document = await io.read(`${ADVENTURERS}/karakterler/${spec.source}.glb`);
  await repaint(document, spec.swatches);
  for (const entry of spec.props) {
    const prop = await io.read(`${entry.dir ?? `${ADVENTURERS}/silahlar`}/${entry.file}.gltf`);
    await repaint(prop, entry.swatches ?? spec.swatches);
    if (entry.glass) splitGlass(prop);
    if (entry.cut) cutTriangles(prop, entry.cut);
    attach(document, prop, entry, nodeNamed(document, entry.joint));
  }
  for (const node of document.getRoot().listNodes()) if (spec.drop?.includes(node.getName())) node.dispose();
  if (spec.donor) {
    const donor = await io.read(`${ADVENTURERS}/karakterler/${spec.donor.source}.glb`);
    await repaint(donor, spec.donor.swatches);
    borrow(document, donor, spec.donor.meshes);
  }
  await write(io, document, `${OUT}/${spec.id}.glb`);
}

async function buildLantern(io: NodeIO): Promise<void> {
  const document = await io.read(`${HALLOWEEN}/lantern_hanging.gltf`);
  await repaint(document, LANTERN);
  splitGlass(document);
  await write(io, document, `${OUT}/lantern.glb`);
}

async function write(io: NodeIO, document: Document, path: string): Promise<void> {
  await document.transform(dedup(), prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(path, document);
  console.log(`${path}  ${(statSync(path).size / 1024).toFixed(0)} kB`);
}

/** Root and hips travel is removed: the simulation owns displacement. */
function pin(values: Float32Array, rest: readonly number[], keepSway: boolean): void {
  const startZ = values[2]!;
  for (let i = 0; i < values.length; i += 3) {
    if (!keepSway) values[i] = rest[0]!;
    values[i + 2] = keepSway ? startZ : rest[2]!;
  }
}

interface ClipData {
  duration: number;
  speed?: number;
  phase?: number;
  apex?: number;
  contact?: number;
  follow?: number;
}

/** One document with the bare skeleton and every listed clip, translations only on root and hips. */
async function buildAnimations(io: NodeIO): Promise<void> {
  const target = new Document();
  const buffer = target.createBuffer();
  const scene = target.createScene('rig');
  const bones = new Map<string, Node>();
  const data: Record<string, ClipData> = {};

  for (const [file, wanted] of Object.entries(CLIPS)) {
    const source = await io.read(`${RIGS}${file}.glb`);
    const roots = source.getRoot().listScenes()[0]!.listChildren();
    if (bones.size === 0) {
      const copy = (node: Node): Node => {
        const bone = target
          .createNode(node.getName())
          .setTranslation(node.getTranslation())
          .setRotation(node.getRotation())
          .setScale(node.getScale());
        bones.set(node.getName(), bone);
        for (const child of node.listChildren()) if (!child.getMesh()) bone.addChild(copy(child));
        return bone;
      };
      for (const node of roots) if (!node.getMesh()) scene.addChild(copy(node));
    }
    const rig = buildRig(roots);
    for (const name of wanted) {
      const animation = source.getRoot().listAnimations().find((a) => a.getName() === name);
      if (!animation) throw new Error(`clip "${name}" not found in ${file}`);
      const out = target.createAnimation(name);
      for (const channel of animation.listChannels()) {
        const node = channel.getTargetNode()!;
        const bone = bones.get(node.getName());
        const path = channel.getTargetPath()!;
        const moves = node.getName() === 'root' || node.getName() === 'hips';
        if (!bone || path === 'scale' || path === 'weights' || (path === 'translation' && !moves)) continue;
        const sampler = channel.getSampler()!;
        const values = new Float32Array(sampler.getOutput()!.getArray()!);
        if (path === 'translation') {
          // Hips keep their side-to-side weight shift in loops; lunges and dodges lose all travel.
          const travels = /Dodge|Jump|Attack/.test(name);
          if (node.getName() === 'root') pin(values, node.getTranslation(), false);
          else if (travels) pin(values, node.getTranslation(), true);
        }
        const copySampler = target
          .createAnimationSampler()
          .setInterpolation(sampler.getInterpolation())
          .setInput(
            target.createAccessor().setType('SCALAR').setArray(new Float32Array(sampler.getInput()!.getArray()!)).setBuffer(buffer),
          )
          .setOutput(
            target
              .createAccessor()
              .setType(path === 'rotation' ? 'VEC4' : 'VEC3')
              .setArray(values)
              .setBuffer(buffer),
          );
        out.addSampler(copySampler);
        out.addChannel(target.createAnimationChannel().setTargetNode(bone).setTargetPath(path).setSampler(copySampler));
      }
      const clip = toClip(animation);
      const entry: ClipData = { duration: Math.round(clip.duration * 1000) / 1000 };
      if (LOCOMOTION.includes(name)) Object.assign(entry, measureStride(rig, clip));
      if (SWINGS.test(name)) Object.assign(entry, measureSwing(rig, clip));
      data[name] = entry;
    }
  }
  await target.transform(resample({ tolerance: 0.00015 }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(`${OUT}/anims.glb`, target);
  console.log(`${OUT}/anims.glb  ${(statSync(`${OUT}/anims.glb`).size / 1024).toFixed(0)} kB, ${Object.keys(data).length} clips`);
  writeFileSync(`${DATA}/clips.json`, `${JSON.stringify(data, null, 1)}\n`);
}

mkdirSync(OUT, { recursive: true });
mkdirSync(DATA, { recursive: true });
const io = await createIo();
for (const spec of CHARACTERS) await buildCharacter(io, spec);
await buildLantern(io);
await buildAnimations(io);
