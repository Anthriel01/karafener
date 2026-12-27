/** Loads the shipped character GLBs once. */
import type { Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CHARACTER_MODELS } from '../../content/animsets/data/models';
import { ClipLibrary, readRig } from '../anim/clips';
import { mergeParts } from './mergeParts';

export interface CharacterAssets {
  readonly models: ReadonlyMap<string, Group>;
  readonly lantern: Group;
  readonly clips: ClipLibrary;
}

const url = (file: string): string => `${import.meta.env.BASE_URL}models/characters/${file}.glb`;

export async function loadCharacterAssets(): Promise<CharacterAssets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = [...new Set(['hero', ...Object.values(CHARACTER_MODELS).map((m) => m.file)])];
  const [anims, lantern, ...models] = await Promise.all(
    ['anims', 'lantern', ...files].map((file) => loader.loadAsync(url(file))),
  );
  for (const model of models) mergeParts(model.scene);
  return {
    clips: new ClipLibrary(readRig(anims!.scene), anims!.animations),
    lantern: lantern!.scene,
    models: new Map(files.map((file, i) => [file, models[i]!.scene])),
  };
}
