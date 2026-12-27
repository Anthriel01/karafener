/** The sound pack tools/audio-pack.mjs writes: "KFA1", index length, JSON index, raw files. */
const MAGIC = 0x4b464131;

export function readPack(pack: ArrayBuffer): Map<string, Uint8Array> {
  const head = new DataView(pack);
  if (pack.byteLength < 8 || head.getUint32(0) !== MAGIC) throw new Error('not a sound pack');
  const data = 8 + head.getUint32(4, true);
  const json = new TextDecoder().decode(new Uint8Array(pack, 8, data - 8));
  const index = JSON.parse(json) as Record<string, [at: number, length: number]>;
  return new Map(Object.entries(index).map(([name, [at, length]]) => [name, new Uint8Array(pack, data + at, length)]));
}
