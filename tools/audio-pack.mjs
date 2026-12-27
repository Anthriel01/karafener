/**
 * How assets/audio is shipped. Nothing there carries an audio extension or media type, so download
 * managers leave it alone:
 *
 *   assets/audio/v/  Ogg Vorbis        assets/audio/a/  AAC in MP4
 *     sfx.kfa       every short sound of that codec in one file
 *     <loop>.kfa    one music or ambience loop, the encoded file as it is
 *
 * A pack is "KFA1", a little-endian uint32 with the index length, the index as JSON
 * ({ name: [offset, length] }, offsets counted from the end of the index), then the raw bytes.
 * src/audio/pack.ts reads the same layout.
 *
 *   node tools/audio-pack.mjs <dir>           publishes <dir>/<name>.ogg|.m4a (others stay as they are)
 *   node tools/audio-pack.mjs --unpack <dir>  writes the shipped sounds back out as .ogg|.m4a
 */
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = resolve(import.meta.dirname, '../assets/audio');
export const CODECS = [
  { ext: 'ogg', dir: 'v' },
  { ext: 'm4a', dir: 'a' },
];
const isLoop = (name) => /^(music|amb)-/.test(name);

export function encodePack(entries) {
  const sorted = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const index = {};
  let offset = 0;
  for (const [name, bytes] of sorted) {
    index[name] = [offset, bytes.length];
    offset += bytes.length;
  }
  const json = Buffer.from(JSON.stringify(index));
  const head = Buffer.alloc(8);
  head.write('KFA1');
  head.writeUInt32LE(json.length, 4);
  return Buffer.concat([head, json, ...sorted.map(([, bytes]) => bytes)]);
}

export function decodePack(pack) {
  if (pack.subarray(0, 4).toString() !== 'KFA1') throw new Error('not a sound pack');
  const data = 8 + pack.readUInt32LE(4);
  const index = JSON.parse(pack.subarray(8, data).toString());
  return new Map(Object.entries(index).map(([name, [at, length]]) => [name, pack.subarray(data + at, data + at + length)]));
}

/**
 * Takes the encoded files of `stage` into assets/audio. With `replace`, `stage` is the whole bank and
 * anything it does not have is removed.
 */
export function publish(stage, { replace = false, out = OUT } = {}) {
  for (const { ext, dir } of CODECS) {
    const to = join(out, dir);
    mkdirSync(to, { recursive: true });
    const packFile = join(to, 'sfx.kfa');
    const short = !replace && existsSync(packFile) ? decodePack(readFileSync(packFile)) : new Map();
    const loops = new Set();
    for (const file of readdirSync(stage).filter((f) => f.endsWith(`.${ext}`))) {
      const name = file.slice(0, -ext.length - 1);
      const bytes = readFileSync(join(stage, file));
      if (!isLoop(name)) short.set(name, bytes);
      else {
        loops.add(`${name}.kfa`);
        writeFileSync(join(to, `${name}.kfa`), bytes);
      }
    }
    writeFileSync(packFile, encodePack(short));
    if (replace) for (const file of readdirSync(to)) if (file !== 'sfx.kfa' && !loops.has(file)) rmSync(join(to, file));
  }
}

export function unpack(to, from = OUT) {
  mkdirSync(to, { recursive: true });
  for (const { ext, dir } of CODECS) {
    for (const file of readdirSync(join(from, dir))) {
      const bytes = readFileSync(join(from, dir, file));
      if (file === 'sfx.kfa') for (const [name, sound] of decodePack(bytes)) writeFileSync(join(to, `${name}.${ext}`), sound);
      else writeFileSync(join(to, `${file.slice(0, -4)}.${ext}`), bytes);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [first, second] = process.argv.slice(2);
  if (first === '--unpack' && second) unpack(resolve(second));
  else if (first && first !== '--unpack') publish(resolve(first));
  else {
    console.log('usage: audio-pack.mjs <dir> | --unpack <dir>');
    process.exit(1);
  }
}
