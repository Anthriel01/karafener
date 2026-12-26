/**
 * Owner: engineer D. Owns the running simulation and reacts to it: screens, saving, level changes,
 * death, level ups and settings. Every module it drives is injected, so the flow is testable headless.
 */
import type { AudioEngine, AudioMode, SoundId } from '../audio';
import type { BarkVoice } from '../content/barks';
import { BOSS_CARD_MS, OPENING } from '../content/cinematics';
import { setLocale, t, tMaybe, type Locale } from '../content/strings';
import { FixedLoop } from '../core/fixedLoop';
import type { InputSource } from '../input';
import type { GameRenderer } from '../render';
import { createSimulation } from '../sim/createSimulation';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import { emptyCommand } from '../sim/contracts/input';
import type { Simulation } from '../sim/contracts/simulation';
import { PLAYER_ID, TICK_MS, type EntityId, type Vec2 } from '../sim/contracts/types';
import { createProfile, offeredSeals, sealsOf } from '../sim/progression';
import type { RoomSealsModel, ScreenModel, Settings, SpeechBubble, Ui, UiCallbacks } from '../ui';
import { createBarkDirector } from './barks';
import { DEATH, deathStage } from './deathMoment';
import { createProjector } from './projector';
import { roomSeed } from './seed';
import { loadSave, newRunSave, SAVE_KEY, writeSave, type SaveData, type SaveStorage } from './save';
import { createScreenMachine, type ScreenState } from './screenMachine';
import { createTelemetry, type TelemetryStore } from './telemetry';

/** At most this many catch-up steps per frame (100 ms). */
const MAX_STEPS = 6;
/** A longer frame (hidden tab, debugger) counts as this much. */
const MAX_FRAME_MS = 250;
/** Where words hang, metres above the feet. */
const HEAD_M = 2.15;
const BOSS_HEAD_M = 2.9;

const VOICES: Record<Exclude<BarkVoice, 'none'>, SoundId> = {
  mutter: 'voice-mutter',
  ask: 'voice-ask',
  tired: 'voice-tired',
  boss: 'boss-lost',
};

export interface GameDeps {
  content: ContentIndex;
  renderer: GameRenderer;
  audio: AudioEngine;
  ui: Ui;
  input: InputSource;
  storage: () => SaveStorage;
  /** Dice for the room behind the title, and for runs when `newSeed` is not given. */
  seed: number;
  /** A fresh seed for each new game. */
  newSeed?(): number;
  startLevelId: string;
  /** Hands a text file to the player. */
  download(fileName: string, text: string): void;
  /** Lets the page follow settings (CSS hooks, document language). */
  applyDocument?(settings: Readonly<Settings>): void;
  /** The system asks for less motion: used as the default of a first visit. */
  preferCalm?: boolean;
  /** The browser's language: used until the player picks one. */
  locale?: Locale;
  /** Size of the page; without it no words hang over actors. */
  viewport?(): { width: number; height: number };
}

export class Game implements UiCallbacks {
  private sim: Simulation;
  private levelId: string;
  private alpha = 0;
  private mode: AudioMode = 'title';
  private deadMs = 0;
  private cinematicMs = 0;
  private killer: { id: EntityId | null; pos: Vec2 } = { id: null, pos: { x: 0, z: 0 } };
  private pendingExit: string | null = null;
  /** True once the current sim is part of a real run (not the backdrop behind the title). */
  private running = false;
  /** Boss health left at the best earlier try, for the notch on its bar. */
  private bossMark: number | null = null;
  private readonly save: SaveData;
  private readonly usedKeys: Set<string>;
  private readonly telemetry: TelemetryStore;
  private readonly barks = createBarkDirector();
  private readonly loop = new FixedLoop({ stepMs: TICK_MS, maxSteps: MAX_STEPS });
  private readonly screens = createScreenMachine((next) => this.enter(next));

  constructor(private readonly deps: GameDeps) {
    const firstVisit = !this.hasStoredSave();
    this.save = loadSave(deps.storage, deps.locale);
    if (firstVisit && deps.preferCalm) {
      this.save.settings.reduceFlashes = true;
      this.save.settings.screenShake = false;
    }
    this.usedKeys = new Set(this.save.usedKeys);
    this.telemetry = createTelemetry(deps.storage);
    this.levelId = this.knownLevel(this.save.run?.levelId);
    this.sim = this.createSim();
    this.applySettings();
    deps.ui.show(this.model('title'));
  }

  get view() {
    return this.sim.view;
  }

  get screen(): ScreenState {
    return this.screens.current;
  }

  get canContinue(): boolean {
    return this.save.run !== null && !this.save.run.profile.completed;
  }

  get settings(): Readonly<Settings> {
    return this.save.settings;
  }

  // ---- menu actions ----

  onContinue(): void {
    if (this.screens.current !== 'title') return;
    if (!this.canContinue) return this.onNewGame();
    this.begin(this.knownLevel(this.save.run?.levelId));
  }

  onNewGame(): void {
    if (this.screens.current !== 'title') return;
    this.save.run = newRunSave(this.deps.startLevelId, this.deps.newSeed?.() ?? this.deps.seed);
    writeSave(this.deps.storage, this.save);
    // The first room is built behind the opening, so it is ready when the pictures end.
    this.newRun(this.deps.startLevelId);
    this.running = true;
    this.screens.go('opening');
  }

  /** Any key, or the end of its time: the opening or the boss card gives way to the room. */
  onSkipCinematic(): void {
    if (this.screens.current !== 'opening' && this.screens.current !== 'bossCard') return;
    this.screens.go('playing');
    this.announce();
  }

  onResume(): void {
    if (this.screens.current === 'paused') this.screens.go('playing');
  }

  onRestartRoom(): void {
    if (this.screens.current !== 'paused') return;
    this.persist();
    this.newRun(this.levelId);
    this.screens.go('playing');
    this.announce();
  }

  onQuit(): void {
    this.persist();
    this.running = false;
    this.pendingExit = null;
    this.screens.go('title');
  }

  onPickUpgrade(id: string): void {
    if (this.screens.current !== 'upgrade') return;
    this.sim.applyUpgrade(id);
    this.persist();
    // Several levels at once: the next pair of cards.
    if (this.view.player.pendingUpgradeChoices.length > 0) return this.offerCards();
    this.screens.go('playing');
    if (this.pendingExit !== null) this.leaveRoom();
  }

  /** Any key during the death moment, once it has been felt. */
  onSkipDeath(): void {
    if (this.screens.current === 'dead' && this.deadMs >= DEATH.skipAfterMs) this.respawn();
  }

  onOpenSettings(): void {
    this.screens.go('settings');
  }

  onOpenCredits(): void {
    this.screens.go('credits');
  }

  onBack(): void {
    if (this.screens.back()) this.deps.audio.play('ui-back');
  }

  onSettings(patch: Partial<Settings>): void {
    const language = this.save.settings.language;
    Object.assign(this.save.settings, patch);
    writeSave(this.deps.storage, this.save);
    this.applySettings();
    // Every word on screen changes with the language.
    if (this.save.settings.language !== language && this.screens.current === 'settings') {
      this.deps.ui.show(this.model('settings'));
    }
  }

  onExportTelemetry(): void {
    this.telemetry.flush();
    this.deps.download('karafener-kayit.json', this.telemetry.exportJson());
  }

  onSound(id: Parameters<UiCallbacks['onSound']>[0]): void {
    this.deps.audio.play(id);
  }

  // ---- input and window ----

  /** Esc: one step back from wherever the player is. */
  onEscape(): void {
    switch (this.screens.current) {
      case 'playing':
        return this.pause();
      case 'paused':
        return this.onResume();
      case 'settings':
      case 'credits':
        return this.onBack();
    }
  }

  pause(): void {
    if (this.screens.current !== 'playing') return;
    this.persist();
    this.screens.go('paused');
    this.deps.audio.play('ui-open');
  }

  /** The page is being hidden or closed. */
  suspend(): void {
    this.pause();
    this.persist();
  }

  // ---- frame ----

  frame(rawMs: number): void {
    const { renderer, ui, input, audio } = this.deps;
    const frameMs = Math.min(MAX_FRAME_MS, Math.max(0, rawMs));
    if (this.screens.current === 'playing') {
      this.telemetry.tick(frameMs, this.view);
      if (this.save.run) this.save.run.stats.playMs += frameMs;
      this.alpha = this.loop.advance(frameMs, () => {
        // A step may have ended the run; the remaining catch-up steps are skipped.
        if (this.screens.current !== 'playing' || this.pendingExit !== null) return;
        this.sim.step(input.sample());
        this.dispatch(this.sim.drainEvents());
      });
      this.settle();
    } else if (this.screens.current === 'dead') {
      this.die(frameMs);
    } else if (this.screens.current === 'opening' || this.screens.current === 'bossCard') {
      this.cinematicMs += frameMs;
      const total = this.screens.current === 'opening' ? OPENING.totalMs : BOSS_CARD_MS;
      if (this.cinematicMs >= total) this.onSkipCinematic();
      else ui.updateCinematic?.(this.cinematicMs);
    }
    renderer.render(this.view, this.alpha, frameMs);
    ui.updateHud(this.view, frameMs);
    this.speak(frameMs);
    audio.update(this.view, this.mode, frameMs);
  }

  private dispatch(events: SimEvent[]): void {
    if (events.length === 0) return;
    const { renderer, audio, ui } = this.deps;
    const view = this.view;
    renderer.handleEvents(events, view);
    audio.handleEvents(events, view);
    ui.handleEvents(events, view);
    this.telemetry.record(events, view);
    this.barks.observe(events, view);
    const stats = this.save.run?.stats;
    for (const event of events) {
      switch (event.type) {
        case 'lamp:absorbed':
          if (stats && event.byId === PLAYER_ID) stats.lampsSnuffed++;
          break;
        case 'ability:absorbed':
          this.usedKeys.add('Q');
          break;
        case 'dash':
          if (event.actorId === PLAYER_ID) this.usedKeys.add('Space');
          break;
        case 'takedown':
          if (stats && event.sourceId === PLAYER_ID) stats.takedowns++;
          break;
        case 'awareness:changed':
          if (stats && event.to === 'alerted' && event.from !== 'alerted') stats.alarms++;
          break;
        case 'checkpoint:reached':
          this.persist();
          break;
        case 'room:exit':
          this.pendingExit = event.to;
          break;
        case 'player:died': {
          const killer = view.actors.find((a) => a.id === event.byId);
          this.killer = { id: killer?.id ?? null, pos: { ...(killer?.pos ?? event.pos) } };
          if (stats) stats.deaths++;
          this.persist();
          this.screens.go('dead');
          audio.die();
          break;
        }
      }
    }
    if (view.player.sneaking) this.usedKeys.add('Shift');
  }

  /** The death moment: the world crawls, the lights go, one word, and straight back. */
  private die(frameMs: number): void {
    const { renderer, ui } = this.deps;
    this.deadMs += frameMs;
    if (this.deadMs >= DEATH.totalMs) return this.respawn();
    const stage = deathStage(this.deadMs);
    if (stage.simRate > 0) {
      const still = emptyCommand();
      this.alpha = this.loop.advance(frameMs * stage.simRate, () => {
        this.sim.step(still);
        renderer.handleEvents(this.sim.drainEvents(), this.view);
      });
    }
    const pos = this.view.actors.find((a) => a.id === this.killer.id)?.pos ?? this.killer.pos;
    renderer.setDeathFade?.(stage.dark, pos);
    ui.updateDeath?.({ word: stage.word, black: stage.black });
  }

  private respawn(): void {
    this.deps.renderer.setDeathFade?.(0, null);
    this.newRun(this.levelId);
    this.screens.go('playing');
    this.deps.audio.revive();
    this.announce();
  }

  private projector() {
    const { viewport, renderer, content } = this.deps;
    if (!viewport) return null;
    const { width, height } = viewport();
    return createProjector(
      (x, y) => renderer.screenToGround(x, y),
      width,
      height,
      content.balance.presentation.cameraPitchDeg,
    );
  }

  /** Watchmen's voices and the few words over their heads. */
  private speak(frameMs: number): void {
    const { audio, ui } = this.deps;
    if (this.screens.current !== 'playing') return ui.updateBarks?.([]);
    const view = this.view;
    const { voices, lines } = this.barks.update(frameMs, view);
    for (const cue of voices) {
      const actor = view.actors.find((a) => a.id === cue.actorId);
      if (actor) audio.playAt(VOICES[cue.voice], actor.pos, view);
    }
    const project = this.save.settings.barks && lines.length ? this.projector() : null;
    const bubbles: SpeechBubble[] = [];
    for (const line of project ? lines : []) {
      const actor = view.actors.find((a) => a.id === line.actorId);
      if (!actor) continue;
      const pos = {
        x: actor.prevPos.x + (actor.pos.x - actor.prevPos.x) * this.alpha,
        z: actor.prevPos.z + (actor.pos.z - actor.prevPos.z) * this.alpha,
      };
      const rise = actor.height - view.player.height + (actor.isBoss ? BOSS_HEAD_M : HEAD_M);
      const at = project?.(pos, rise);
      if (at) bubbles.push({ id: line.actorId, text: t(line.key), ...at });
    }
    ui.updateBarks?.(bubbles);
  }

  /** After the steps of a frame: level ups first, then the door. */
  private settle(): void {
    if (this.screens.current !== 'playing') return;
    // A card picked after the last door would never be used: straight to the ending.
    const theEnd = this.pendingExit !== null && !this.deps.content.levels.has(this.pendingExit);
    if (this.view.player.pendingUpgradeChoices.length > 0 && !theEnd) {
      this.screens.go('upgrade');
      this.deps.audio.peak('upgrade');
      return;
    }
    if (this.pendingExit !== null) this.leaveRoom();
  }

  private offerCards(): void {
    this.deps.ui.show(this.model('upgrade'));
    this.deps.audio.peak('upgrade');
  }

  private leaveRoom(): void {
    const to = this.pendingExit;
    this.pendingExit = null;
    if (to === null) return;
    this.persist();
    // "end", or a level that does not exist yet: the story is over.
    if (!this.deps.content.levels.has(to)) {
      if (this.save.run) this.save.run.profile.completed = true;
      writeSave(this.deps.storage, this.save);
      this.running = false;
      this.screens.go('ending');
      return;
    }
    this.newRun(to, true);
    this.persist();
    this.announce();
  }

  private begin(levelId: string): void {
    this.newRun(levelId);
    this.running = true;
    this.screens.go('playing');
    this.announce();
  }

  /** The room's name; before it, once per game, the face of the boss who waits there. */
  private announce(): void {
    const run = this.save.run;
    const boss = this.view.actors.find((a) => a.isBoss && a.alive);
    if (boss && run && !run.met.includes(boss.defId)) {
      run.met.push(boss.defId);
      writeSave(this.deps.storage, this.save);
      this.screens.go('bossCard');
      return;
    }
    this.deps.ui.enterRoom(this.roomName(this.levelId), { bossMark: this.bossMark, usedKeys: this.usedKeys });
  }

  private enter(next: ScreenState): void {
    this.loop.reset();
    this.deps.input.setEnabled(next === 'playing');
    // Overlays and pictures keep the music of what is behind them.
    if (next !== 'settings' && next !== 'credits' && next !== 'opening' && next !== 'bossCard') this.mode = next;
    if (next === 'dead') this.deadMs = 0;
    if (next === 'opening' || next === 'bossCard') this.cinematicMs = 0;
    this.deps.ui.show(this.model(next));
  }

  private roomName(levelId: string): string {
    return tMaybe(`level.${levelId}.name`) ?? this.deps.content.levels.get(levelId).name;
  }

  private cards(ids: readonly string[]) {
    const { upgrades } = this.deps.content;
    return ids
      .filter((id) => upgrades.has(id))
      .map((id) => ({
        id,
        name: tMaybe(`card.${id}.name`) ?? upgrades.get(id).name,
        text: tMaybe(`card.${id}.text`) ?? upgrades.get(id).text,
      }));
  }

  /** The rooms in play order, each with the seals it can hand out and those earned. */
  private sealLedger(): RoomSealsModel[] {
    const { content, startLevelId } = this.deps;
    const profile = this.save.run?.profile ?? createProfile();
    const rooms: RoomSealsModel[] = [];
    const seen = new Set<string>();
    for (let id = startLevelId; content.levels.has(id) && !seen.has(id); ) {
      seen.add(id);
      const level = content.levels.get(id);
      const offered = offeredSeals(level, (def) => content.bosses.has(def));
      rooms.push({ name: this.roomName(id), offered, earned: sealsOf(profile, id) });
      id = level.exits[0]?.to ?? 'end';
    }
    return rooms;
  }

  private model(screen: ScreenState): ScreenModel {
    const player = this.view.player;
    switch (screen) {
      case 'title':
        return { screen, canContinue: this.canContinue };
      case 'bossCard': {
        const id = this.view.actors.find((a) => a.isBoss && a.alive)?.defId ?? '';
        return { screen, id, name: tMaybe(`actor.${id}`) ?? id };
      }
      case 'paused':
        return { screen, roomName: this.roomName(this.levelId), cards: this.cards(player.upgrades), seals: this.sim.roomSeals() };
      case 'settings':
        return { screen, settings: this.save.settings };
      case 'upgrade':
        return { screen, cards: this.cards(player.pendingUpgradeChoices) };
      case 'ending': {
        const stats = this.save.run?.stats;
        return {
          screen,
          stats: {
            playMs: stats?.playMs ?? 0,
            deaths: stats?.deaths ?? 0,
            lampsSnuffed: stats?.lampsSnuffed ?? 0,
            takedowns: stats?.takedowns ?? 0,
            alarms: stats?.alarms ?? 0,
            level: player.level,
          },
          rooms: this.sealLedger(),
        };
      }
      default:
        return { screen };
    }
  }

  /** `walkedIn` keeps what the player toggled: a door is not a new start. */
  private newRun(levelId: string, walkedIn = false): void {
    this.levelId = levelId;
    const run = this.save.run;
    if (run) {
      run.attempts[levelId] = (run.attempts[levelId] ?? 0) + 1;
      writeSave(this.deps.storage, this.save);
    }
    this.sim = this.createSim();
    this.alpha = 0;
    this.pendingExit = null;
    this.telemetry.newRun();
    this.barks.reset();
    this.loop.reset();
    this.deps.renderer.reset();
    if (!walkedIn) this.deps.input.reset();
    // Forgets held keys; re-arm when already playing (level change).
    this.deps.input.setEnabled(this.screens.current === 'playing');
  }

  private createSim(): Simulation {
    const { content } = this.deps;
    const run = this.save.run;
    const profile = run?.profile ?? createProfile();
    this.bossMark = profile.bossBest[this.levelId] ?? null;
    const seed = run ? roomSeed(run.seed || this.deps.seed, this.levelId, run.attempts[this.levelId] ?? 0) : this.deps.seed;
    return createSimulation({ level: content.levels.get(this.levelId), seed, profile, content });
  }

  private knownLevel(id: string | undefined): string {
    return id && this.deps.content.levels.has(id) ? id : this.deps.startLevelId;
  }

  private applySettings(): void {
    const { audio, input, renderer, applyDocument } = this.deps;
    const s = this.save.settings;
    setLocale(s.language);
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    input.setSneakToggle(s.sneakMode === 'toggle');
    renderer.setOptions?.({ screenShake: s.screenShake, reduceFlashes: s.reduceFlashes });
    applyDocument?.(s);
  }

  private persist(): void {
    this.save.usedKeys = [...this.usedKeys];
    if (!this.running || !this.save.run) return;
    this.save.run.profile = this.sim.snapshotProfile();
    // Past an exit, the room and the checkpoint in the profile must name the same place.
    const exit = this.pendingExit;
    this.save.run.levelId = exit !== null && this.deps.content.levels.has(exit) ? exit : this.levelId;
    writeSave(this.deps.storage, this.save);
    this.telemetry.flush();
  }

  private hasStoredSave(): boolean {
    try {
      return this.deps.storage().getItem(SAVE_KEY) !== null;
    } catch {
      return false;
    }
  }
}
