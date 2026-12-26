/**
 * WebAudio plumbing: buses, a capped voice pool, lazy loading with an m4a fallback, loop layers.
 *
 *   sfx, ambience → sfx bus ──────────────────┐
 *   music → duck → music bus → gate → thin ───┴→ world (moment muffle) → held (tension muffle) ─┐
 *   cues (heartbeat, breath, the death moment) → cue bus ───────────────────────────────────────┴→ master → hush → out
 *
 * Cues stay clear while the world is muffled; `hush` is the silence right before a peak.
 */
import { LOOPS, SOUNDS, type LoopId, type SoundDef, type SoundId } from './sounds';

const MAX_VOICES = 24;
const FADE_S = 1.4;
/** A filter at this frequency is not heard. */
const OPEN_HZ = 20000;
const UNDERWATER_HZ = 320;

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
  /** Seconds the change to `level` takes. */
  fade: number;
}

export interface PlayOptions {
  gain?: number;
  pan?: number;
  /** Seconds from now. */
  delay?: number;
  /** Bypasses the muffles. */
  cue?: boolean;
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

interface Graph {
  context: AudioContext;
  master: GainNode;
  hush: GainNode;
  music: GainNode;
  duck: GainNode;
  gate: GainNode;
  thin: BiquadFilterNode;
  sfx: GainNode;
  cue: GainNode;
  moment: BiquadFilterNode;
  held: BiquadFilterNode;
}

function buildGraph(context: AudioContext): Graph {
  const gain = () => context.createGain();
  const filter = (type: BiquadFilterType, hz: number) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = 0.5;
    return node;
  };
  const graph: Graph = {
    context,
    master: gain(),
    hush: gain(),
    music: gain(),
    duck: gain(),
    gate: gain(),
    thin: filter('highpass', 10),
    sfx: gain(),
    cue: gain(),
    moment: filter('lowpass', OPEN_HZ),
    held: filter('lowpass', OPEN_HZ),
  };
  graph.duck.connect(graph.music).connect(graph.gate).connect(graph.thin).connect(graph.moment);
  graph.sfx.connect(graph.moment);
  graph.moment.connect(graph.held).connect(graph.master);
  graph.cue.connect(graph.master);
  graph.master.connect(graph.hush).connect(context.destination);
  return graph;
}

export function createEngine(volumes: Volumes) {
  let graph: Graph | null = null;
  let ext: 'ogg' | 'm4a' = 'ogg';
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const ready = new Map<string, AudioBuffer>();
  const loops = new Map<LoopId, Loop>();
  const playing: { sound: SoundId; source: AudioBufferSourceNode; cue: boolean }[] = [];
  const startedAt = new Map<SoundId, number>();
  let duckUntil = 0;
  let bed = 1;
  /** Last level scheduled on the duck node, so a frame loop does not pile up automation. */
  let ducked = -1;
  let heldMuffle = false;
  let thinned = false;

  const curve = (v: number) => v * v; // closer to how loudness is heard than a straight line

  async function fetchBuffer(ctx: AudioContext, name: string, type: 'ogg' | 'm4a'): Promise<AudioBuffer> {
    const response = await fetch(`audio/${name}.${type}`);
    if (!response.ok) throw new Error(`audio/${name}.${type}: ${response.status}`);
    return ctx.decodeAudioData(await response.arrayBuffer());
  }

  function load(name: string): Promise<AudioBuffer | null> {
    const ctx = graph?.context;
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
    if (!graph) return;
    const now = graph.context.currentTime;
    graph.master.gain.setTargetAtTime(curve(volumes.master), now, 0.03);
    graph.music.gain.setTargetAtTime(curve(volumes.music), now, 0.03);
    graph.sfx.gain.setTargetAtTime(curve(volumes.sfx), now, 0.03);
    graph.cue.gain.setTargetAtTime(curve(volumes.sfx), now, 0.03);
  }

  /** Replaces whatever was scheduled on `param` with a ramp from where it is now. */
  function ramp(param: AudioParam, points: readonly (readonly [seconds: number, value: number])[]): void {
    const now = graph!.context.currentTime;
    const from = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
    for (const [seconds, value] of points) param.linearRampToValueAtTime(value, now + seconds);
  }

  return {
    get context() {
      return graph?.context ?? null;
    },
    /** Must first be called from a user gesture. */
    unlock() {
      if (typeof AudioContext === 'undefined') return;
      if (!graph) {
        graph = buildGraph(new AudioContext());
        ext = new Audio().canPlayType('audio/ogg; codecs=vorbis') ? 'ogg' : 'm4a';
        applyVolumes();
        for (const def of Object.values(SOUNDS)) for (const file of def.files) void load(file);
        // An alarm must hit at once, so no music layer may wait for its download.
        for (const id of Object.keys(LOOPS)) void load(id);
      }
      if (graph.context.state === 'suspended') void graph.context.resume();
    },
    setVolumes(next: Volumes) {
      volumes = { ...next };
      applyVolumes();
    },
    /** One shot; the sound's own volume comes from the bank. */
    play(sound: SoundId, { gain = 1, pan = 0, delay = 0, cue = false }: PlayOptions = {}) {
      const ctx = graph?.context;
      if (!graph || !ctx || ctx.state !== 'running' || gain < 0.02) return;
      const def: SoundDef = SOUNDS[sound];
      const now = ctx.currentTime;
      if (now - (startedAt.get(sound) ?? -1) < (def.gapMs ?? 40) / 1000) return;
      if (delay === 0 && playing.filter((v) => v.sound === sound).length >= (def.voices ?? 3)) return;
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
      source.connect(level).connect(panner).connect(cue ? graph.cue : graph.sfx);
      const voice = { sound, source, cue };
      playing.push(voice);
      source.onended = () => {
        const at = playing.indexOf(voice);
        if (at >= 0) playing.splice(at, 1);
        panner.disconnect();
      };
      source.start(now + delay);
      if (def.duck) this.duck(def.duck, def.duckMs === undefined ? buffer.duration : def.duckMs / 1000);
    },
    /** Dip the music for a moment. */
    duck(amount: number, seconds: number) {
      if (!graph) return;
      const now = graph.context.currentTime;
      duckUntil = now + Math.min(seconds, 2.5);
      ducked = bed * (1 - amount);
      graph.duck.gain.setTargetAtTime(ducked, now, 0.05);
    },
    /** Everything falls quiet for `seconds`, then comes back at once: play the peak after it. */
    hush(seconds: number) {
      if (!graph) return;
      ramp(graph.hush.gain, [
        [0.035, 0.02],
        [seconds - 0.012, 0.02],
        [seconds, 1],
      ]);
    },
    /** A short underwater dip of the world (near escape). */
    dip(hz: number, seconds: number) {
      if (!graph) return;
      ramp(graph.moment.frequency, [
        [0.05, hz],
        [seconds, hz],
        [seconds + 0.18, OPEN_HZ],
      ]);
    },
    /** The world sinks under water and the music drops away. */
    sink(seconds: number) {
      if (!graph) return;
      ramp(graph.moment.frequency, [[seconds, UNDERWATER_HZ]]);
      ramp(graph.gate.gain, [[seconds * 2, 0]]);
    },
    /** Back up: queued cues stop, the world clears and the music comes in harder than it left. */
    surface() {
      if (!graph) return;
      for (const voice of playing.filter((v) => v.cue)) voice.source.stop();
      ramp(graph.hush.gain, [[0.05, 1]]);
      ramp(graph.moment.frequency, [[0.25, OPEN_HZ]]);
      ramp(graph.gate.gain, [
        [0.15, 1.35],
        [1.6, 1.35],
        [3.5, 1],
      ]);
    },
    /** Last breath: sounds muffle while the player is nearly gone, the music thins while the boss is. */
    tension(muffle: boolean, thin: boolean) {
      if (!graph) return;
      const now = graph.context.currentTime;
      if (muffle !== heldMuffle) {
        heldMuffle = muffle;
        graph.held.frequency.setTargetAtTime(muffle ? 900 : OPEN_HZ, now, 0.25);
      }
      if (thin !== thinned) {
        thinned = thin;
        graph.thin.frequency.setTargetAtTime(thin ? 700 : 10, now, 0.5);
      }
    },
    /** Music bed level outside of ducks (lower in menus). */
    setBed(level: number) {
      bed = level;
    },
    /** Wanted level of each loop; anything not mentioned keeps its level. `fade` in seconds. */
    setLoop(id: LoopId, level: number, fade = FADE_S) {
      const ctx = graph?.context;
      if (!graph || !ctx) return;
      let loop = loops.get(id);
      if (!loop) {
        if (level <= 0) return;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(id.startsWith('music') ? graph.duck : graph.sfx);
        loop = { source: null, gain, level: 0, stopAt: 0, loading: false, fade };
        loops.set(id, loop);
      }
      const current = loop;
      if (level > 0 && !current.source && !current.loading) {
        current.loading = true;
        void load(id).then((buffer) => {
          current.loading = false;
          if (!buffer || graph?.context !== ctx) return;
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
      current.fade = fade;
      ramp(current.gain.gain, [[fade, level * LOOPS[id]]]);
      current.stopAt = level > 0 ? 0 : ctx.currentTime + fade + FADE_S;
    },
    /** Housekeeping once per frame. */
    tick() {
      if (!graph) return;
      const now = graph.context.currentTime;
      if (now >= duckUntil && ducked !== bed) {
        ducked = bed;
        graph.duck.gain.setTargetAtTime(bed, now, 0.4);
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
      void graph?.context.suspend();
    },
    close() {
      void graph?.context.close();
      graph = null;
      buffers.clear();
      ready.clear();
      loops.clear();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
