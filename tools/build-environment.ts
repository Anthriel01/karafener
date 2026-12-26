/**
 * npm exec vite-node tools/build-environment.ts
 * Flatten the CC0 kit hierarchy and sample its gradient atlases at the original vertices.
 * No runtime atlas switches. The only detached parts are the lamps' existing glass faces.
 */
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { basename, join, sep } from 'node:path';
import { Document, NodeIO, getBounds, type GLTF, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { transformPrimitive, weld, prune } from '@gltf-transform/functions';
import sharp from 'sharp';

const source = '.downloads/deepseek-research';
const output = 'assets/models/environment';
const files = (await readdir(source, { recursive: true })).filter(f => /\.gl(tf|b)$/.test(f));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const pack = new Document();
const scene = pack.createScene('Kandiye');
const buffer = pack.createBuffer();
const surface = pack.createMaterial('patina').setRoughnessFactor(0.9);

// Opt in explicitly. Never overwrite the customs kit when building the expansion.
const salt = process.argv.includes('--salt');
const saltPicks = {
  'Dungeon-Remastered': { crust: 'floor_dirt_large', frost: 'floor_dirt_large_rocky', pan: 'floor_foundation_allsides' },
  'Halloween-Bits': { hook: 'post' },
  'fantasy-town-kit': { mill: 'watermill-wide', paddles: 'watermill', timber: 'pillar-wood',
    shutter: 'wall-wood-detail-cross', shutterDoor: 'wall-wood-door', vent: 'wall-wood-window-small' },
  'Medieval-Hexagon': { crystals: 'mountain_A', scatter: 'mountain_C', saltPile: 'hills_B' },
  'pirate-kit': { dam: 'structure-fence', leanTo: 'structure-roof',
    spade: 'tool-shovel' },
  'medieval_village_extracted': { rail: 'Prop_WoodenFence_Single', kilnRoof: 'Roof_RoundTiles_4x6',
    gable: 'Roof_FrontSupports', brace: 'Roof_Support2', truss: 'Wall_Plaster_WoodGrid' },
  'fantasy_props_megakitstandard': { pail: 'Bucket_Wooden_1', chain: 'Chain_Coil' },
};

const picks = {
  'Dungeon-Remastered': {
    paving: 'floor_tile_large', chipped: 'floor_tile_small_broken_A', drain: 'floor_tile_grate',
    dockwall: 'floor_foundation_allsides', cornice: 'barrier', masonry: 'wall',
    arch: 'wall_doorway', lattice: 'wall_archedwindow_gated', stairs: 'stairs_walled',
    pier: 'pillar', column: 'column', banner: 'banner_patternA_blue',
    box: 'box_large', stack: 'crates_stacked', cask: 'barrel_large',
    tun: 'keg_decorated', weighing: 'table_medium', door: 'wall_doorway',
    boards: 'floor_wood_large', debris: 'rubble_half',
  },
  'Furniture-Bits': { runner: 'rug_rectangle_stripes_A' },
  'Halloween-Bits': { lamp: 'post_lantern', lantern: 'lantern_standing' },
  'fantasy-town-kit': {
    hip: 'roof-point', awning: 'overhang', shutters: 'wall-window-shutters',
    pipe: 'chimney', chimney: 'chimney-top', cypress: 'tree-high', cart: 'cart',
  },
  'castle-kit': { plane: 'ground', turret: 'tower-square-top-roof-rounded', tower: 'tower-square-mid-windows' },
  'graveyard-kit': { bale: 'hay-bale-bundled', basket: 'fire-basket' },
  'pirate-kit': { skiff: 'boat-row-large', ship: 'ship-small', jetty: 'structure-platform-dock' },
  'medieval_village_extracted': { tiles: 'Roof_RoundTiles_4x4', plaster: 'Wall_Plaster_Window_Thin_Round',
    vine: 'Prop_Vine1', stoneTrim: 'DoorFrame_Round_Brick' },
  'fantasy_props_megakitstandard': { scroll: 'Scroll_1', cauldron: 'Cauldron', rope: 'Rope_3', sack: 'Bag', jar: 'Vase_2' },
};

async function load(kit: string, name: string) {
  const path = files.find(f => f.includes(kit) &&
    [name + '.gltf.glb', name + '.glb', name + '.gltf'].includes(basename(f)));
  if (!path) throw new Error('Missing kit model ' + name);
  const village = kit === 'medieval_village_extracted';
  if (!kit.startsWith('fantasy_props') && !village) return io.read(join(source, path));
  // Quaternius stores the PNGs two directories above the glTF, with bare filenames.
  const json: GLTF.IGLTF = JSON.parse(await readFile(join(source, path), 'utf8'));
  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  for (const { uri } of [...json.images ?? [], ...json.buffers ?? []]) {
    if (uri) resources[uri] = await readFile(join(source, path, '..', uri.endsWith('.png') ?
      [village ? '.' : '..', '..', 'Textures', uri.replace('Leaf_png', 'Leaf')].join(sep) : uri));
  }
  return io.readJSON({ json, resources });
}

async function atlas(tex: Texture) {
  const { data, info } = await sharp(tex.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (u: number, v: number) => {
    const x = Math.floor((u - Math.floor(u)) * info.width);
    const y = Math.floor((v - Math.floor(v)) * info.height);
    const i = (y * info.width + x) * 3;
    return [data[i]!, data[i + 1]!, data[i + 2]!] as const;
  };
}

// Keep the painted value gradients while moving saturated reds, blues and greens into the night palette.
function grade(key: string, r: number, g: number, b: number, height: number) {
  const value = (r * 0.3 + g * 0.55 + b * 0.15) / 150;
  if (salt) {
    const pale = ['crust', 'frost', 'pan', 'crystals', 'scatter', 'saltPile'].includes(key);
    const base = pale ? [228, 224, 202] : key === 'kilnRoof' || key === 'leanTo' ? [81, 109, 112]
      : key === 'truss' && value > 0.8 ? [182, 175, 145] : b >= r ? [110, 126, 126] : [155, 110, 75];
    const tone = pale ? 0.84 + value * 0.15 : 0.34 + value * 0.68;
    const foot = key === 'crust' || key === 'frost' ? 1 : 0.62 + 0.38 * Math.min(1, height * 2.3);
    return base.map(v => Math.round(255 * Math.pow(Math.min(1, v * tone * foot / 255), 2.2)));
  }
  const metal = b >= r;
  let tint = metal ? [123, 142, 145] : [157, 122, 91];
  if (['paving', 'drain', 'chipped'].includes(key)) tint = [177, 185, 182];
  if (key === 'pipe') tint = [164, 94, 50];
  if (key === 'runner') tint = value > 1.12 ? [53, 111, 110] : [215, 170, 110];
  if (key === 'scroll') tint = [198, 170, 118];
  if (key === 'tiles') tint = [80, 102, 109];
  if (key === 'plaster') tint = [136, 149, 142];
  if (key === 'stoneTrim') tint = [193, 163, 116];
  if (key === 'vine') tint = [52, 92, 73];
  if (key === 'hip' || (key === 'turret' && metal)) tint = [72, 102, 106];
  if (key === 'shutters' || key === 'turret' || key === 'tower') {
    if (!metal) tint = [98, 80, 65];
    if (key === 'shutters' && metal) tint = [156, 168, 158];
  }
  if (key === 'cypress') tint = [50, 92, 84];
  if (key === 'banner') tint = b - r > 35 ? [41, 100, 104] : [143, 126, 99];
  if (key === 'cauldron' || key === 'basket') tint = [166, 100, 67];
  if (key === 'bale') tint = g > 120 ? [164, 137, 103] : [83, 94, 93];
  if (key === 'lamp' || key === 'lantern') tint = metal ? [136, 104, 73] : [109, 86, 64];
  if (key === 'ship' && metal) tint = [73, 99, 106];
  if (key === 'rope' || key === 'sack') tint = [150, 128, 92];
  const foot = ['paving', 'drain', 'chipped', 'pipe'].includes(key) ? 1 : 0.68 + 0.32 * Math.min(1, height * 3);
  return tint.map(v => Math.round(255 * Math.pow(Math.min(1, v * (0.22 + value * 0.8) * foot / 255), 2.2)));
}

for (const [kit, names] of Object.entries(salt ? saltPicks : picks)) {
  for (const [key, name] of Object.entries(names as Record<string, string>)) {
    const doc = await load(kit, name);
    const { min, max } = getBounds(doc.getRoot().listScenes()[0]!);
    const pos: number[] = [], normal: number[] = [], colors: number[] = [], coords: number[] = [];
    const solid: number[] = [], glass: number[] = [];
    for (const node of doc.getRoot().listNodes()) {
      if (key === 'arch' && node.getName() === 'wall_doorway_door') continue;
      for (const part of node.getMesh()?.listPrimitives() ?? []) {
        transformPrimitive(part, node.getWorldMatrix());
        const points = part.getAttribute('POSITION')!;
        const uv = part.getAttribute('TEXCOORD_0')!;
        const sample = await atlas(part.getMaterial()!.getBaseColorTexture()!);
        const offset = pos.length / 3;
        const luminous = [];
        for (let i = 0; i < points.getCount(); i++) {
          const p = points.getElement(i, []);
          const x = p[0]! - (min[0] + max[0]) / 2;
          const z = p[2]! - (min[2] + max[2]) / 2;
          const y = p[1]! - min[1];
          pos.push(x, y, z);
          normal.push(...part.getAttribute('NORMAL')!.getElement(i, []));
          const st = uv.getElement(i, []);
          const [r, g, b] = sample(st[0]!, st[1]!);
          luminous.push((key === 'lamp' || key === 'lantern') && r > 225 && b < 120);
          colors.push(...grade(key, r, g, b, y / (max[1] - min[1] || 1)));
          if (key === 'vine') coords.push(st[0]!, st[1]!);
          else coords.push(x / (max[0] - min[0]) + 0.5, z / (max[2] - min[2]) + 0.5);
        }
        const indices = part.getIndices()!;
        for (let i = 0; i < indices.getCount(); i += 3) {
          const a = indices.getScalar(i);
          const target = luminous[a] ? glass : solid;
          target.push(offset + a, offset + indices.getScalar(i + 1), offset + indices.getScalar(i + 2));
        }
      }
    }
    if (['lamp', 'lantern'].includes(key) && !glass.length) throw new Error('No glass in ' + key);
    for (const group of [solid, glass]) {
      if (!group.length) continue;
      const id = key + (group === glass ? 'Glass' : '');
      const primitive = pack.createPrimitive().setMaterial(surface)
        .setIndices(pack.createAccessor().setType('SCALAR').setArray(new Uint16Array(group)).setBuffer(buffer))
        .setAttribute('POSITION', pack.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
        .setAttribute('NORMAL', pack.createAccessor().setType('VEC3').setArray(new Float32Array(normal)).setBuffer(buffer))
        .setAttribute('COLOR_0', pack.createAccessor().setType('VEC3').setArray(new Uint8Array(colors)).setNormalized(true).setBuffer(buffer));
      if (['paving', 'chipped', 'drain', 'vine', 'crust', 'frost'].includes(id)) primitive.setAttribute('TEXCOORD_0',
        pack.createAccessor().setType('VEC2').setArray(new Float32Array(coords)).setBuffer(buffer));
      scene.addChild(pack.createNode(id).setMesh(pack.createMesh(id).addPrimitive(primitive)));
    }
  }
}
await pack.transform(weld(), prune({ keepAttributes: true }));
await mkdir(output, { recursive: true });
await io.write(join(output, salt ? 'tuzhane.glb' : 'kandiye.glb'), pack);
await mkdir('assets/textures', { recursive: true });
if (salt) {
  await sharp(join(source, 'textures/acg-extracted/PavingStones049/PavingStones049_1K-JPG_Roughness.jpg'))
    .greyscale().linear(0.48, 135).resize(768).webp({ quality: 85 }).toFile('assets/textures/salt.webp');
} else {
  await sharp(join(source, 'textures/ph-cobblestone_floor_04_diff_1k.jpg'))
    .greyscale().linear(0.48, 134).webp({ quality: 85 }).toFile('assets/textures/quay.webp');
  await sharp(join(source, 'oga/medieval_village_extracted/Textures/T_VineLeaf.png'))
    .resize(256).webp().toFile('assets/textures/leaves.webp');
}
console.log('Packed', scene.listChildren().length, 'environment meshes');
