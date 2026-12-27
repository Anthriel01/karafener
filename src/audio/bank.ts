/**
 * The decoded sounds: fetched once, the other codec when one will not decode, silence when neither
 * arrives. Decoding needs no gesture, playing does: before the first one an offline context decodes.
 */
import { soundFiles, soundUrl, type Codec, type Read } from './files';
import { SOUNDS, type LoopId, type SoundDef } from './sounds';

const filesWhere = (late: boolean): string[] => [
  ...new Set(Object.values<SoundDef>(SOUNDS).flatMap((def) => (Boolean(def.late) === late ? def.files : []))),
];
/** The short sounds the title and the first steps need, and the ones that can follow. */
export const earlyFiles = (): string[] => filesWhere(false);
export const lateFiles = (): string[] => filesWhere(true);

export function createBank(read: Read, live: () => BaseAudioContext | undefined) {
  const encoded = soundFiles(read);
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const decoded = new Map<string, AudioBuffer>();
  let picked: Codec | undefined;
  const codec = (): Codec =>
    (picked ??= typeof Audio !== 'undefined' && !new Audio().canPlayType('audio/ogg; codecs=vorbis') ? 'm4a' : 'ogg');
  let offline: BaseAudioContext | undefined;
  const decoder = (): BaseAudioContext | undefined =>
    live() ?? (offline ??= typeof OfflineAudioContext === 'undefined' ? undefined : new OfflineAudioContext(2, 1, 44100));

  const decode = async (ctx: BaseAudioContext, name: string, type: Codec): Promise<AudioBuffer> =>
    ctx.decodeAudioData(await encoded(name, type));

  function load(name: string): Promise<AudioBuffer | null> {
    const ctx = decoder();
    if (!ctx) return Promise.resolve(null);
    let buffer = buffers.get(name);
    if (!buffer) {
      buffer = decode(ctx, name, codec())
        .catch(() => decode(ctx, name, codec() === 'ogg' ? 'm4a' : 'ogg'))
        .then((sound) => {
          decoded.set(name, sound);
          return sound;
        })
        .catch(() => null); // A missing sound is silence, not a crash.
      buffers.set(name, buffer);
    }
    return buffer;
  }

  return {
    load,
    ready: (name: string) => decoded.get(name),
    /** The files the short sounds and these loops are read from. */
    files: (ids: readonly LoopId[]): string[] => [soundUrl('', codec()), ...ids.map((id) => soundUrl(id, codec()))],
    /** Decodes the early short sounds and these loops; `report` gets 0..1. */
    async prepare(ids: readonly LoopId[], report?: (share: number) => void): Promise<void> {
      const names = [...earlyFiles(), ...ids];
      let done = 0;
      await Promise.all(names.map((name) => load(name).then(() => report?.(++done / names.length))));
    },
    clear() {
      buffers.clear();
      decoded.clear();
    },
  };
}
