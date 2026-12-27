/**
 * Where each sound's bytes are: the short ones in one pack per codec, every loop in a file of its own.
 * No audio extension anywhere, so a download manager does not take the game's sounds for itself.
 */
import { readPack } from './pack';

export type Codec = 'ogg' | 'm4a';
/** A whole file's bytes. The app hands in one that keeps them and reports progress. */
export type Read = (url: string) => Promise<ArrayBuffer>;

const DIR: Record<Codec, string> = { ogg: 'v', m4a: 'a' };

export const isLoop = (name: string): boolean => /^(music|amb)-/.test(name);

export const soundUrl = (name: string, codec: Codec): string => `audio/${DIR[codec]}/${isLoop(name) ? name : 'sfx'}.kfa`;

export const readFile: Read = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
};

export function soundFiles(read: Read) {
  const packs = new Map<string, Promise<Map<string, Uint8Array>>>();
  /** The encoded sound, as a copy of its own: decoding takes it over. */
  return async function encoded(name: string, codec: Codec): Promise<ArrayBuffer> {
    const url = soundUrl(name, codec);
    if (isLoop(name)) return (await read(url)).slice(0);
    let pack = packs.get(url);
    if (!pack) packs.set(url, (pack = read(url).then(readPack)));
    const bytes = (await pack).get(name);
    if (!bytes) throw new Error(`${url}: no ${name}`);
    return bytes.slice().buffer;
  };
}
