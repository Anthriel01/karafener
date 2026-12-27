/**
 * The game as the screens and the frame loop see it: what each button does and what a frame does on
 * each screen. Rooms and screens themselves are in `flow`.
 */
import type { CosmeticSlot } from '../content/cosmetics';
import { FINALE_SCENE } from '../content/cinematics';
import type { ShiftId } from '../content/modifiers';
import { TICK_MS } from '../sim/contracts/types';
import type { Settings, UiCallbacks } from '../ui';
import { GameFlow } from './flow';
import { TIMED } from './screenMachine';
import { pageAt } from './menus';
import { routePad } from './padRouting';
import { HIDEOUT } from './route';

export type { GameDeps } from './flow';

/** A longer frame (hidden tab, debugger) counts as this much. */
const MAX_FRAME_MS = 250;

export class Game extends GameFlow implements UiCallbacks {
  // ---- menu actions ----

  onContinue(): void {
    if (this.screens.current !== 'title' || this.deps.loading?.busy) return;
    if (!this.canContinue) return this.onNewGame();
    this.begin(this.session.savedRoom());
  }

  onNewGame(): void {
    if (this.screens.current !== 'title' || this.deps.loading?.busy) return;
    this.session.newRun(this.deps.startLevelId);
    // The first room is built behind the opening, so it is ready when the pictures end.
    this.newRun(this.deps.startLevelId);
    this.session.running = true;
    this.screens.go('opening');
  }

  onNewNight(): void {
    if (this.screens.current !== 'ending' && this.screens.current !== 'title') return;
    if (this.deps.loading?.busy) return;
    this.session.newNight();
    this.begin(this.deps.startLevelId);
  }

  /** Any key, or the end of its time: the picture gives way to the room. */
  onSkipCinematic(): void {
    if (this.screens.current === 'ending') {
      if (this.pictureMs !== null && this.pictureMs >= FINALE_SCENE.pictureSkipAfterMs) this.rollCredits();
      return;
    }
    if (this.screens.current === 'shades') {
      if (this.arena.skippable) this.endReplay();
      return;
    }
    if (TIMED[this.screens.current] === undefined) return;
    this.screens.go('playing');
    this.announce();
  }

  onResume(): void {
    if (this.screens.current === 'paused') this.screens.go('playing');
  }

  onRestartRoom(): void {
    if (this.screens.current !== 'paused') return;
    this.persist();
    this.newRun(this.session.levelId);
    this.screens.go('playing');
    this.announce();
  }

  onQuit(): void {
    this.persist();
    this.session.running = false;
    this.session.pendingExit = null;
    this.session.daily = null;
    this.screens.go('title');
  }

  onPickUpgrade(id: string): void {
    if (this.screens.current !== 'upgrade') return;
    this.session.sim.applyUpgrade(id);
    this.persist();
    // Several levels at once: the next pair of cards.
    if (this.view.player.pendingUpgradeChoices.length > 0) return this.offerCards();
    this.screens.go('playing');
    if (this.session.pendingExit !== null) this.leaveRoom();
  }

  /** Any key during the death moment, once it has been felt. */
  onSkipDeath(): void {
    if (this.screens.current === 'dead' && this.death.skippable) this.respawn();
  }

  readonly onOpenSettings = () => void this.screens.go('settings');
  readonly onOpenCredits = () => void this.screens.go('credits');
  readonly onOpenPages = () => this.pages.openPages();
  readonly onOpenHideout = () => this.pages.openHideout();
  readonly onWear = (slot: CosmeticSlot, id: string | null) => this.pages.wear(slot, id);
  readonly onOpenChest = () => this.pages.openChest();
  readonly onShift = (id: ShiftId, on: boolean) => this.pages.shift(id, on);
  readonly onDaily = () => this.pages.daily();
  readonly onStartDaily = () => this.pages.startDaily();
  readonly onCopyDaily = () => this.pages.copyDaily();

  onBack(): void {
    if (this.screens.current === 'daily') return this.onQuit();
    if (this.screens.back()) this.deps.audio.play('ui-back');
  }

  onSettings(patch: Partial<Settings>): void {
    const { settings } = this.session.save;
    const language = settings.language;
    Object.assign(settings, patch);
    this.session.write();
    this.applySettings();
    // Every word on screen changes with the language.
    if (settings.language === language) return;
    // The station's name is set once, when it comes within reach: set it again.
    const { station } = this;
    this.station = null;
    this.reach(station);
    if (this.screens.current === 'settings') this.deps.ui.show(this.model('settings'));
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
      case 'shades':
        return this.onSkipCinematic();
      case 'settings':
      case 'credits':
      case 'hideout':
      case 'daily':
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
    const { renderer, ui, audio } = this.deps;
    const frameMs = Math.min(MAX_FRAME_MS, Math.max(0, rawMs));
    this.pollPad();
    const screen = this.screens.current;
    if (screen === 'playing') this.play(frameMs);
    else if (screen === 'dead') this.die(frameMs);
    else if (screen === 'shades') this.replay(frameMs);
    else if (screen === 'ending' && this.pictureMs !== null) {
      this.pictureMs += frameMs;
      if (this.pictureMs >= FINALE_SCENE.pictureMs) this.rollCredits();
    }
    else if (TIMED[screen] !== undefined) {
      this.cinematicMs += frameMs;
      if (this.cinematicMs >= TIMED[screen]) this.onSkipCinematic();
      else ui.updateCinematic?.(this.cinematicMs);
    }
    renderer.render(this.view, this.alpha, frameMs);
    ui.updateHud(this.view, frameMs);
    if (this.screens.current === 'playing' && !this.finale.active) {
      this.speech.update(frameMs, this.view, this.alpha, this.settings.barks);
    } else ui.updateBarks?.([]);
    audio.update(this.view, this.mode, frameMs);
  }

  private play(frameMs: number): void {
    const { input } = this.deps;
    const { session } = this;
    this.telemetry.tick(frameMs, this.view);
    if (session.daily) session.save.daily!.playMs += frameMs;
    else if (session.save.run) session.save.run.stats.playMs += frameMs;
    this.alpha = this.loop.advance(frameMs, () => {
      // A step may have ended the run; the remaining catch-up steps are skipped.
      if (this.screens.current !== 'playing' || session.pendingExit !== null) return;
      const cmd = this.finale.aim(input.sample(), this.view);
      session.sim.step(cmd);
      const events = session.sim.drainEvents();
      this.dispatch(events);
      this.arena.sample(this.view);
      this.finale.listen(cmd, TICK_MS);
      this.reach(session.levelId === HIDEOUT && !session.daily ? pageAt(this.view.player.pos) : null);
      if (cmd.interact && this.station) this.onOpenHideout();
    });
    if (this.screens.current !== 'playing') return;
    if (this.finale.closes(frameMs, this.view)) this.closeStory();
    if (this.arena.due(frameMs, session.pendingExit !== null)) this.screens.go('shades');
    else this.settle();
  }

  private die(frameMs: number): void {
    const { renderer, ui } = this.deps;
    const step = this.death.step(frameMs, { sim: this.session.sim, loop: this.loop, renderer, ui });
    if (step.alpha !== null) this.alpha = step.alpha;
    if (step.done) this.respawn();
  }

  /** Every earlier try walks the arena once more and flows into the lantern. */
  private replay(frameMs: number): void {
    const { renderer, audio } = this.deps;
    const view = this.view;
    const step = this.arena.step(frameMs, view);
    renderer.setDeathFade?.(step.dark, view.player.pos);
    if (step.drink) {
      const pos = view.player.pos;
      renderer.handleEvents([{ type: 'ability:absorbed', kind: 'echo', pos, emberGain: 0, tick: view.tick }], view);
      audio.play('echo');
    }
    if (step.done) this.endReplay();
  }

  private endReplay(): void {
    this.arena.end();
    this.deps.renderer.setDeathFade?.(0, null);
    this.screens.go('playing');
  }

  private pollPad(): void {
    const { input, ui } = this.deps;
    const presses = input.poll?.() ?? [];
    const device = input.device ?? 'keys';
    if (device !== this.device) {
      this.device = device;
      ui.setDevice?.(device);
    }
    for (const press of presses) {
      routePad(press, this.pictureMs !== null && this.screens.current === 'ending' ? 'shades' : this.screens.current, {
        pause: () => this.pause(),
        skipDeath: () => this.onSkipDeath(),
        skipPicture: () => this.onSkipCinematic(),
        escape: () => this.onEscape(),
        menu: (action) => ui.pad?.(action),
      });
    }
  }
}
