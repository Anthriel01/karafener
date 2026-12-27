/** Which files a room needs, what they are called on the loading line, and how heavy each one is. */
import { themeFor, type LoopId } from '../../audio';
import { CHARACTER_MODELS } from '../../content/animsets/data/models';
import { district } from '../../content/environment/district';
import { kitUrl, lateUrl, manifest, quayTexture, saltUrl } from '../../content/environment/manifest';
import type { LevelDef } from '../../sim/contracts/level';

export type Part = 'sounds' | 'characters' | 'city';

export interface Item {
  url: string;
  part: Part;
  /** Rough size, bytes: its share of the bar. */
  weight: number;
  /** Without it the game cannot start. A sound is not: it is silence. */
  required: boolean;
}

/** Sizes in kB, rounded; a stale entry only bends the bar a little. */
const KB: Record<string, number> = {
  anims: 450, hayali: 180, lantern: 15, kandiye: 500, perde: 315, tuzhane: 250, quay: 100, ocak: 115,
  salt: 55, avlu: 50, leaves: 15, sfx: 900,
};
const OTHER_KB: Record<Part, number> = { sounds: 300, characters: 130, city: 100 };

export function item(url: string, part: Part): Item {
  const name = url.slice(url.lastIndexOf('/') + 1, url.lastIndexOf('.'));
  return { url, part, weight: (KB[name] ?? OTHER_KB[part]) * 1000, required: part !== 'sounds' };
}

/** Every model the world's figures are made of: the renderer takes them all at once. */
export function characterFiles(): string[] {
  const files = new Set(['anims', 'lantern', 'hero', ...Object.values(CHARACTER_MODELS).map((m) => m.file)]);
  return [...files].map((file) => `models/characters/${file}.glb`);
}

/** The kit and textures of one room. Kept in step with render/environment/index.ts. */
export function roomFiles(level: LevelDef): string[] {
  const urls = new Set(district(level).map((piece) => manifest[piece.asset].url));
  const paving = level.theme === 'foundry' ? 'textures/ocak.webp'
    : ['garden', 'theatre', 'workshop', 'cistern'].includes(level.theme) ? 'textures/avlu.webp' : quayTexture;
  return [
    kitUrl,
    ...[saltUrl, lateUrl].filter((url) => urls.has(url)),
    paving,
    'textures/leaves.webp',
    ...(level.theme === 'saltworks' ? ['textures/salt.webp'] : []),
  ];
}

/** The loops a room opens with: its quiet music and its air. */
export function openingLoops(levelId: string): LoopId[] {
  const theme = themeFor(levelId);
  return [...(Object.keys(theme.music.calm ?? {}) as LoopId[]), theme.air[0]];
}
