/**
 * WebAudio plumbing: buses, a capped voice pool, lazy loading with an m4a fallback, loop layers.
 *   sfx / ambience → sfx bus ┐
 *   music → duck → music bus ┴→ master → speakers
 */
import { LOOPS, SOUNDS, type LoopId, type SoundDef, type SoundId } from './sounds';

const MAX_VOICES = 24;
const FADE_S = 1.4;

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
}

interface Loop {
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  /** Wanted level 0..1; the loop is stopped a while after it reaches 0. */
  level: number;
  stopAt: number;
  loading: boolean;
}

/** AAC pads both ends with silence; loop only what carries signal. */
function signalBounds(buffer: AudioBuffer): { start: number; end: number } {
  const data = buffer.getChannelData(0);
  let first = 0;
  let last = data.length - 1;
  while (first < last && Math.abs(data[first] as number) < 1e-4) first++;
  while (last > first && Math.abs(data[last] as number) < 1e-4) last--;
  return { start: first / buffer.sampleRate, end: (last + 1) / buffer.sampleRate };
}

export function createEngine(volumes: Volumes) {
  let context: AudioContext | null = null;
  let master: GainNode;
  let musicBus: GainNode;
  let duckNode: GainNode;
  let sfxBus: GainNode;
  let ext: 'ogg' | 'm4a' = 'ogg';
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const ready = new Map<string, AudioBuffer>();
  const loops = new Map<LoopId, Loop>();
  const playing: { sound: SoundId; source: AudioBufferSourceNode }[] = [];
  const startedAt = new Map<SoundId, number>();
  let duckUntil = 0;
  let bed = 1;
  /** Last level scheduled on the duck node, so a frame loop does not pile up automation. */
  let ducked = -1;

  const curve = (v: number) => v * v; // closer to how loudness is heard than a straight line

  async function fetchBuffer(ctx: AudioContext, name: string, type: 'ogg' | 'm4a'): Promise<AudioBuffer> {
    const response = await fetch(`audio/${name}.${type}`);
    if (!response.ok) throw new Error(`audio/${name}.${type}: ${response.status}`);
    return ctx.decodeAudioData(await response.arrayBuffer());
  }

  function load(name: string): Promise<AudioBuffer | null> {
    const ctx = context;
    if (!ctx) return Promise.resolve(null);
    let buffer = buffers.get(name);
    if (!buffer) {
      buffer = fetchBuffer(ctx, name, ext)
        .catch(() => fetchBuffer(ctx, name, ext === 'ogg' ? 'm4a' : 'ogg'))
        .then((decoded) => {
          ready.set(name, decoded);
          return decoded;
        })
        .catch(() => null); // A missing sound is silence, not a crash.
      buffers.set(name, buffer);
    }
    return buffer;
  }

  function applyVolumes(): void {
    if (!context) return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(curve(volumes.master), now, 0.03);
    musicBus.gain.setTargetAtTime(curve(volumes.music), now, 0.03);
    sfxBus.gain.setTargetAtTime(curve(volumes.sfx), now, 0.03);
  }

  return {
    get context() {
      return context;
    },
    /** Must first be called from a user gesture. */
    unlock() {
      if (typeof AudioContext === 'undefined') return;
      if (!context) {
        context = new AudioContext();
        ext = new Audio().canPlayType('audio/ogg; codecs=vorbis') ? 'ogg' : 'm4a';
        master = context.createGain();
        musicBus = context.createGain();
        duckNode = context.createGain();
        sfxBus = context.createGain();
        duckNode.connect(musicBus);
        musicBus.connect(master);
        sfxBus.connect(master);
        master.connect(context.destination);
        applyVolumes();
        for (const def of Object.values(SOUNDS)) for (const file of def.files) void load(file);
      }
      if (context.state === 'suspended') void context.resume();
    },
    setVolumes(next: Volumes) {
      volumes = { ...next };
      applyVolumes();
    },
    /** One shot. `gain` and `pan` place it; the sound's own volume comes from the bank. */
    play(sound: SoundId, gain = 1, pan = 0) {
      const ctx = context;
      if (!ctx || ctx.state !== 'running' || gain < 0.02) return;
      const def: SoundDef = SOUNDS[sound];
      const now = ctx.currentTime;
      if (now - (startedAt.get(sound) ?? -1) < (def.gapMs ?? 40) / 1000) return;
      if (playing.filter((v) => v.sound === sound).length >= (def.voices ?? 3)) return;
      const file = def.files[Math.floor(Math.random() * def.files.length)] as string;
      const buffer = ready.get(file);
      if (!buffer) return void load(file);
      // Pool full: the oldest voice makes room.
      if (playing.length >= MAX_VOICES) playing.shift()?.source.stop();
      startedAt.set(sound, now);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = (def.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (def.vary ?? 0));
      const level = ctx.createGain();
      level.gain.value = def.volume * gain;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      source.connect(level).connect(panner).connect(sfxBus);
      const voice = { sound, source };
      playing.push(voice);
      source.onended = () => {
        const at = playing.indexOf(voice);
        if (at >= 0) playing.splice(at, 1);
        panner.disconnect();
      };
      source.start();
      if (def.duck) this.duck(def.duck, buffer.duration);
    },
    /** Dip the music for a moment. */
    duck(amount: number, seconds: number) {
      if (!context) return;
      const now = context.currentTime;
      duckUntil = now + Math.min(seconds, 2.5);
      ducked = bed * (1 - amount);
      duckNode.gain.setTargetAtTime(ducked, now, 0.05);
    },
    /** Music bed level outside of ducks (lower in menus). */
    setBed(level: number) {
      bed = level;
    },
    /** Wanted level of each loop; anything not mentioned keeps its level. */
    setLoop(id: LoopId, level: number) {
      const ctx = context;
      if (!ctx) return;
      let loop = loops.get(id);
      if (!loop) {
        if (level <= 0) return;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(id.startsWith('music') ? duckNode : sfxBus);
        loop = { source: null, gain, level: 0, stopAt: 0, loading: false };
        loops.set(id, loop);
      }
      const current = loop;
      if (level > 0 && !current.source && !current.loading) {
        current.loading = true;
        void load(id).then((buffer) => {
          current.loading = false;
          if (!buffer || context !== ctx) return;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const bounds = signalBounds(buffer);
          source.loopStart = bounds.start;
          source.loopEnd = bounds.end;
          source.connect(current.gain);
          source.start(0, bounds.start);
          current.source = source;
        });
      }
      if (current.level === level) return;
      current.level = level;
      current.gain.gain.setTargetAtTime(level * LOOPS[id], ctx.currentTime, FADE_S / 3);
      current.stopAt = level > 0 ? 0 : ctx.currentTime + FADE_S * 2;
    },
    /** Housekeeping once per frame. */
    tick() {
      const ctx = context;
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now >= duckUntil && ducked !== bed) {
        ducked = bed;
        duckNode.gain.setTargetAtTime(bed, now, 0.4);
      }
      for (const loop of loops.values()) {
        if (loop.source && loop.level === 0 && now > loop.stopAt) {
          loop.source.stop();
          loop.source.disconnect();
          loop.source = null;
        }
      }
    },
    suspend() {
      void context?.suspend();
    },
    close() {
      void context?.close();
      context = null;
      buffers.clear();
      ready.clear();
      loops.clear();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
