/** Owner: engineer D. Turns events and the world view into sound and music. */
import type { SimEvent } from '../sim/contracts/events';
import type { Vec2 } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import { createEngine, type Volumes } from './engine';
import { resolveCues } from './mapping';
import { bossBrink, DEATH_CUES, lastBreath, NEAR_MISS, PEAKS, SINK_S, type PeakId } from './moments';
import { createMusicDirector, fadeSeconds, musicTarget, type AudioMode, type MusicState } from './music';
import type { LoopId, SoundId } from './sounds';
import { spatialise } from './spatial';

export type { Volumes } from './engine';
export type { PeakId } from './moments';
export type { AudioMode } from './music';
export type { SoundId } from './sounds';

export interface AudioEngine {
  /** Call from a user gesture (browser autoplay rule). */
  unlock(): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  /** Once per rendered frame: music layers, ambience and sounds that follow state, not events. */
  update(view: WorldView, mode: AudioMode, frameMs: number): void;
  /** Menu sounds. */
  play(sound: SoundId): void;
  /** A sound from a place in the world. */
  playAt(sound: SoundId, pos: Readonly<Vec2>, view: WorldView): void;
  /** A held breath of silence, then the peak. */
  peak(id: PeakId): void;
  /** The death moment begins. */
  die(): void;
  /** Control is back after it (also when it was skipped). */
  revive(): void;
  setVolumes(volumes: Volumes): void;
  /** Tab hidden: stop the clock of the audio device. */
  suspend(): void;
  dispose(): void;
}

const MUSIC_LOOPS: Partial<Record<MusicState, LoopId>> = {
  calm: 'music-calm',
  searching: 'music-searching',
  alerted: 'music-alerted',
  boss: 'music-boss',
  ending: 'music-ending',
};
const HEARTBEAT_MS = 1500;
const MURMUR_MS = 3800;
/** Music level behind menus. */
const BED: Partial<Record<AudioMode, number>> = { paused: 0.35, upgrade: 0.5 };

export function createAudio(options: { cameraYawDeg: number; volumes: Volumes }): AudioEngine {
  const engine = createEngine(options.volumes);
  const director = createMusicDirector();
  let heartbeatMs = 0;
  let murmurMs = 0;
  let drawing = false;

  const playAt = (sound: SoundId, at: Readonly<Vec2>, view: WorldView) => {
    const { gain, pan } = spatialise(at, view.player.pos, options.cameraYawDeg);
    engine.play(sound, { gain, pan });
  };

  const peak = (id: PeakId) => {
    const { hushMs, sound } = PEAKS[id];
    engine.hush(hushMs / 1000);
    engine.play(sound, { delay: hushMs / 1000 });
  };

  return {
    unlock: () => engine.unlock(),
    handleEvents(events, view) {
      for (const cue of resolveCues(events, view)) {
        if (cue.at) playAt(cue.sound, cue.at, view);
        else engine.play(cue.sound);
      }
      const isBoss = (id: number) => view.actors.some((a) => a.id === id && a.isBoss);
      for (const event of events) {
        if (event.type === 'secret:found') peak('secret');
        else if (event.type === 'death' && isBoss(event.actorId)) peak('boss-final');
        else if (event.type === 'actor:extinguished' && isBoss(event.actorId)) peak('boss-absorb');
        else if (event.type === 'suspicion:near-miss') {
          engine.dip(NEAR_MISS.muffleHz, NEAR_MISS.muffleS);
          engine.play('heartbeat', { delay: NEAR_MISS.heartbeatS, cue: true });
          engine.play('breath', { delay: NEAR_MISS.breathS, cue: true, gain: 0.8 });
        }
      }
    },
    update(view, mode, frameMs) {
      if (!engine.context) return;
      engine.setBed(BED[mode] ?? 1);
      // The death moment leaves the layers where they are: the music comes back from there.
      if (mode !== 'dead') {
        const from = director.state;
        const state = director.update(musicTarget(mode, view.actors), frameMs);
        const fade = fadeSeconds(from, state);
        for (const [name, loop] of Object.entries(MUSIC_LOOPS)) engine.setLoop(loop, name === state ? 1 : 0, fade);
      }
      engine.setLoop('amb-harbour', mode === 'ending' ? 0.4 : 1);

      const live = mode === 'playing';
      const relighting = live && view.lamps.find((l) => l.relightProgress > 0);
      engine.setLoop('amb-fire', relighting ? spatialise(relighting.pos, view.player.pos, options.cameraYawDeg).gain : 0);
      engine.tension(live && lastBreath(view.player), live && bossBrink(view.actors));

      // Drawing the bow has no event: watch the draw strength leave zero.
      if (live && !drawing && view.player.drawFraction > 0) engine.play('bow-draw');
      drawing = view.player.drawFraction > 0;

      // An empty lantern, or nearly gone: a low pulse.
      const faint = lastBreath(view.player);
      heartbeatMs = live && view.player.alive && (view.player.embers === 0 || faint) ? heartbeatMs + frameMs : 0;
      if (heartbeatMs >= (faint ? HEARTBEAT_MS * 0.6 : HEARTBEAT_MS)) {
        heartbeatMs = 0;
        engine.play('heartbeat', { cue: true });
      }

      // Searching guards mutter to themselves.
      murmurMs = live ? murmurMs + frameMs : 0;
      if (murmurMs >= MURMUR_MS) {
        murmurMs = 0;
        const searching = view.actors.find((a) => a.alive && a.awareness === 'searching');
        if (searching) playAt('murmur', searching.pos, view);
      }
      engine.tick();
    },
    play: (sound) => engine.play(sound),
    playAt,
    peak,
    die() {
      engine.sink(SINK_S);
      for (const cue of DEATH_CUES) engine.play(cue.sound, { delay: cue.at, gain: cue.gain ?? 1, cue: true });
    },
    revive: () => engine.surface(),
    setVolumes: (volumes) => engine.setVolumes(volumes),
    suspend: () => engine.suspend(),
    dispose: () => engine.close(),
  };
}
