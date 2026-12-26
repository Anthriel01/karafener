/** Owner: engineer D. Owns the running simulation and reacts to it: screens, saving, level changes. */
import type { AudioEngine } from '../audio';
import type { InputSource } from '../input';
import type { GameRenderer } from '../render';
import { FixedLoop } from '../core/fixedLoop';
import { createSimulation } from '../sim/createSimulation';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import type { Simulation } from '../sim/contracts/simulation';
import { TICK_MS } from '../sim/contracts/types';
import type { Ui } from '../ui';
import { loadSave, writeSave, type SaveData, type SaveStorage } from './save';
import { createScreenMachine, type ScreenState } from './screenMachine';

/** At most this many catch-up steps per frame (100 ms). */
const MAX_STEPS = 6;

export interface GameDeps {
  content: ContentIndex;
  renderer: GameRenderer;
  audio: AudioEngine;
  ui: Ui;
  input: InputSource;
  storage: () => SaveStorage;
  seed: number;
  startLevelId: string;
}

export class Game {
  private sim: Simulation;
  private levelId: string;
  private alpha = 0;
  private readonly save: SaveData;
  private readonly loop = new FixedLoop({ stepMs: TICK_MS, maxSteps: MAX_STEPS });
  private readonly screens = createScreenMachine((next) => this.enter(next));

  constructor(private readonly deps: GameDeps) {
    this.save = loadSave(deps.storage);
    deps.audio.setMuted(this.save.settings.muted);
    this.levelId = this.save.profile.checkpoint?.levelId ?? deps.startLevelId;
    if (!deps.content.levels.has(this.levelId)) this.levelId = deps.startLevelId;
    this.sim = this.createSim();
    deps.ui.showScreen(this.screens.current);
  }

  get view() {
    return this.sim.view;
  }

  get screen(): ScreenState {
    return this.screens.current;
  }

  start(): void {
    this.deps.audio.unlock();
    this.restart();
  }

  restart(): void {
    this.newRun(this.levelId);
    this.screens.go('playing');
  }

  resume(): void {
    this.screens.go('playing');
  }

  toTitle(): void {
    // Keep XP gathered since the last autosave.
    this.persist();
    this.screens.go('title');
  }

  togglePause(): void {
    if (this.screens.current === 'playing') this.screens.go('paused');
    else if (this.screens.current === 'paused') this.screens.go('playing');
  }

  pause(): void {
    if (this.screens.current === 'playing') this.screens.go('paused');
  }

  pickUpgrade(id: string): void {
    this.sim.applyUpgrade(id);
    this.persist();
    this.screens.go('playing');
  }

  frame(frameMs: number): void {
    const { renderer, ui, input } = this.deps;
    if (this.screens.current === 'playing') {
      this.alpha = this.loop.advance(frameMs, () => {
        // A step may have ended the run; the remaining catch-up steps are skipped.
        if (this.screens.current !== 'playing') return;
        this.sim.step(input.sample());
        this.dispatch(this.sim.drainEvents());
      });
    }
    renderer.render(this.sim.view, this.alpha, frameMs);
    ui.updateHud(this.sim.view);
  }

  private dispatch(events: SimEvent[]): void {
    const { renderer, audio, ui } = this.deps;
    const view = this.sim.view;
    renderer.handleEvents(events, view);
    audio.handleEvents(events, view);
    ui.handleEvents(events, view);
    for (const event of events) {
      if (event.type === 'player:died') {
        this.persist();
        this.screens.go('dead');
      } else if (event.type === 'room:exit') {
        this.persist();
        if (event.to === 'end') this.screens.go('ending');
        else this.newRun(event.to);
      }
    }
    if (view.player.pendingUpgradeChoices.length > 0) this.screens.go('upgrade');
  }

  private enter(next: ScreenState): void {
    const { ui, input, content } = this.deps;
    this.loop.reset();
    input.setEnabled(next === 'playing');
    const cards =
      next === 'upgrade'
        ? this.sim.view.player.pendingUpgradeChoices.map((id) => content.upgrades.get(id))
        : [];
    ui.showScreen(next, cards);
  }

  private newRun(levelId: string): void {
    this.levelId = levelId;
    this.sim = this.createSim();
    this.alpha = 0;
    this.deps.renderer.reset();
    this.deps.input.reset();
    // reset() forgets held keys; re-arm when already playing (level change).
    this.deps.input.setEnabled(this.screens.current === 'playing');
  }

  private createSim(): Simulation {
    const { content, seed } = this.deps;
    return createSimulation({ level: content.levels.get(this.levelId), seed, profile: this.save.profile, content });
  }

  private persist(): void {
    this.save.profile = this.sim.snapshotProfile();
    writeSave(this.deps.storage, this.save);
  }
}
