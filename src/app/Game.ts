/**
 * Owner: engineer D. Owns the running simulation and reacts to it: screens, saving, level changes,
 * death, level ups and settings. Every module it drives is injected, so the flow is testable headless.
 */
import type { AudioEngine, AudioMode } from '../audio';
import { FixedLoop } from '../core/fixedLoop';
import type { InputSource } from '../input';
import type { GameRenderer } from '../render';
import { createSimulation } from '../sim/createSimulation';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import type { Simulation } from '../sim/contracts/simulation';
import { PLAYER_ID, TICK_MS } from '../sim/contracts/types';
import { createProfile } from '../sim/progression';
import type { DeathInfo, ScreenModel, Settings, Ui, UiCallbacks } from '../ui';
import { loadSave, newRunSave, SAVE_KEY, writeSave, type SaveData, type SaveStorage } from './save';
import { createScreenMachine, type ScreenState } from './screenMachine';
import { createTelemetry, type TelemetryStore } from './telemetry';

/** At most this many catch-up steps per frame (100 ms). */
const MAX_STEPS = 6;
/** The death screen stays this long unless skipped; control returns within 2 s (DESIGN §5). */
export const DEATH_MS = 1600;
/** A longer frame (hidden tab, debugger) counts as this much. */
const MAX_FRAME_MS = 250;

/** Display options the renderer may support; it works without them. */
export interface RenderOptions {
  screenShake: boolean;
  reduceFlashes: boolean;
}

export interface GameDeps {
  content: ContentIndex;
  renderer: GameRenderer & { setOptions?(options: RenderOptions): void };
  audio: AudioEngine;
  ui: Ui;
  input: InputSource;
  storage: () => SaveStorage;
  seed: number;
  startLevelId: string;
  /** Hands a text file to the player. */
  download(fileName: string, text: string): void;
  /** Lets the page follow settings (CSS hooks). */
  applyDocument?(settings: Readonly<Settings>): void;
  /** The system asks for less motion: used as the default of a first visit. */
  preferCalm?: boolean;
}

export class Game implements UiCallbacks {
  private sim: Simulation;
  private levelId: string;
  private alpha = 0;
  private mode: AudioMode = 'title';
  private deadMs = 0;
  private death: DeathInfo = { attackId: null, killerDefId: null };
  private pendingExit: string | null = null;
  /** True once the current sim is part of a real run (not the backdrop behind the title). */
  private running = false;
  private readonly save: SaveData;
  private readonly telemetry: TelemetryStore;
  private readonly loop = new FixedLoop({ stepMs: TICK_MS, maxSteps: MAX_STEPS });
  private readonly screens = createScreenMachine((next) => this.enter(next));

  constructor(private readonly deps: GameDeps) {
    const firstVisit = !this.hasStoredSave();
    this.save = loadSave(deps.storage);
    if (firstVisit && deps.preferCalm) {
      this.save.settings.reduceFlashes = true;
      this.save.settings.screenShake = false;
    }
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
    this.save.run = newRunSave(this.deps.startLevelId);
    writeSave(this.deps.storage, this.save);
    this.begin(this.deps.startLevelId);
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
    if (this.view.player.pendingUpgradeChoices.length > 0) return this.deps.ui.show(this.model('upgrade'));
    this.screens.go('playing');
    if (this.pendingExit !== null) this.leaveRoom();
  }

  onSkipDeath(): void {
    if (this.screens.current !== 'dead') return;
    this.newRun(this.levelId);
    this.screens.go('playing');
    this.announce();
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
    Object.assign(this.save.settings, patch);
    writeSave(this.deps.storage, this.save);
    this.applySettings();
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
      this.deadMs += frameMs;
      if (this.deadMs >= DEATH_MS) this.onSkipDeath();
    }
    renderer.render(this.view, this.alpha, frameMs);
    ui.updateHud(this.view, frameMs);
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
    const stats = this.save.run?.stats;
    for (const event of events) {
      switch (event.type) {
        case 'lamp:absorbed':
          if (stats && event.byId === PLAYER_ID) stats.lampsSnuffed++;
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
        case 'player:died':
          this.death = {
            attackId: event.attackId,
            killerDefId: view.actors.find((a) => a.id === event.byId)?.defId ?? null,
          };
          if (stats) stats.deaths++;
          this.persist();
          this.screens.go('dead');
          break;
      }
    }
  }

  /** After the steps of a frame: level ups first, then the door. */
  private settle(): void {
    if (this.screens.current !== 'playing') return;
    if (this.view.player.pendingUpgradeChoices.length > 0) {
      this.screens.go('upgrade');
      this.deps.audio.play('ui-open');
      return;
    }
    if (this.pendingExit !== null) this.leaveRoom();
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
    this.newRun(to);
    this.persist();
    this.announce();
  }

  private begin(levelId: string): void {
    this.newRun(levelId);
    this.running = true;
    this.screens.go('playing');
    this.announce();
  }

  private announce(): void {
    this.deps.ui.enterRoom(this.view.level.name);
  }

  private enter(next: ScreenState): void {
    this.loop.reset();
    this.deps.input.setEnabled(next === 'playing');
    if (next !== 'settings' && next !== 'credits') this.mode = next;
    if (next === 'dead') this.deadMs = 0;
    this.deps.ui.show(this.model(next));
  }

  private model(screen: ScreenState): ScreenModel {
    const { content } = this.deps;
    const player = this.view.player;
    const names = (ids: readonly string[]) =>
      ids.filter((id) => content.upgrades.has(id)).map((id) => content.upgrades.get(id).name);
    switch (screen) {
      case 'title':
        return { screen, canContinue: this.canContinue };
      case 'paused':
        return {
          screen,
          level: player.level,
          xp: player.xp,
          xpToNext: player.xpToNext,
          cards: names(player.upgrades),
          roomName: this.view.level.name,
        };
      case 'settings':
        return { screen, settings: this.save.settings };
      case 'upgrade':
        return {
          screen,
          level: player.level,
          cards: player.pendingUpgradeChoices
            .filter((id) => content.upgrades.has(id))
            .map((id) => content.upgrades.get(id)),
        };
      case 'dead':
        return { screen, death: this.death, autoMs: DEATH_MS };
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
            cards: names(player.upgrades),
          },
        };
      }
      default:
        return { screen };
    }
  }

  private newRun(levelId: string): void {
    this.levelId = levelId;
    this.sim = this.createSim();
    this.alpha = 0;
    this.pendingExit = null;
    this.telemetry.newRun();
    this.loop.reset();
    this.deps.renderer.reset();
    this.deps.input.reset();
    // reset() forgets held keys; re-arm when already playing (level change).
    this.deps.input.setEnabled(this.screens.current === 'playing');
  }

  private createSim(): Simulation {
    const { content, seed } = this.deps;
    const profile = this.save.run?.profile ?? createProfile();
    return createSimulation({ level: content.levels.get(this.levelId), seed, profile, content });
  }

  private knownLevel(id: string | undefined): string {
    return id && this.deps.content.levels.has(id) ? id : this.deps.startLevelId;
  }

  private applySettings(): void {
    const { audio, input, renderer, applyDocument } = this.deps;
    const s = this.save.settings;
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    input.setSneakToggle(s.sneakMode === 'toggle');
    renderer.setOptions?.({ screenShake: s.screenShake, reduceFlashes: s.reduceFlashes });
    applyDocument?.(s);
  }

  private persist(): void {
    if (!this.running || !this.save.run) return;
    this.save.run.profile = this.sim.snapshotProfile();
    this.save.run.levelId = this.levelId;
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
