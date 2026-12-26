/**
 * Rooms and screens: entering a room, what its events lead to, its door, its screens. `Game` adds
 * the player's choices and the frame loop on top. Every module driven here is injected, so the flow
 * is testable headless.
 */
import type { AudioEngine, AudioMode } from '../audio';
import { BOSS_CARD_MS, OPENING, ZONE_MS } from '../content/cinematics';
import { setLocale, t } from '../content/strings';
import { FixedLoop } from '../core/fixedLoop';
import type { InputSource } from '../input';
import type { GameRenderer } from '../render';
import type { SimEvent } from '../sim/contracts/events';
import { TICK_MS } from '../sim/contracts/types';
import { worn } from '../render/characters/looks';
import type { InputDevice, LedgerTab, ScreenModel, Settings, Ui } from '../ui';
import { createArena } from './arena';
import { createDeathScene } from './deathScene';
import { leadsOn, walkThrough } from './door';
import { createMenus } from './menus';
import { createPageActions } from './pageActions';
import { roomName } from './models';
import { screenModel, type ModelContext } from './screenModel';
import { createScreenMachine, type ScreenState } from './screenMachine';
import { Session, type SessionDeps } from './session';
import { createSpeech } from './speech';
import { roomDone, tally } from './tally';
import { createTelemetry, type TelemetryStore } from './telemetry';

/** At most this many catch-up steps per frame (100 ms). */
const MAX_STEPS = 6;
/** Screens that hold the game for a moment and then give way to the room. */
export const TIMED: Partial<Record<ScreenState, number>> = { opening: OPENING.totalMs, bossCard: BOSS_CARD_MS, zone: ZONE_MS };
/** Overlays and pictures keep the music of what is behind them. */
const KEEPS_MUSIC: ReadonlySet<ScreenState> = new Set<ScreenState>([
  'settings', 'credits', 'hideout', 'opening', 'bossCard', 'zone', 'shades', 'daily',
]);

export interface GameDeps extends SessionDeps {
  renderer: GameRenderer;
  audio: AudioEngine;
  ui: Ui;
  input: InputSource;
  /** Hands a text file to the player. */
  download(fileName: string, text: string): void;
  /** Puts text on the clipboard. */
  copy?(text: string): void;
  /** Lets the page follow settings (CSS hooks, document language). */
  applyDocument?(settings: Readonly<Settings>): void;
  /** Size of the page; without it no words hang over actors. */
  viewport?(): { width: number; height: number };
  today?(): Date;
}

export abstract class GameFlow {
  protected alpha = 0;
  protected mode: AudioMode = 'title';
  protected cinematicMs = 0;
  protected device: InputDevice = 'keys';
  /** The hideout station within reach. */
  protected station: LedgerTab | null = null;
  private zone = { art: '', name: '' };
  /** The ending on screen is the true one: a new night can follow. */
  private trueEnd = false;
  protected readonly session: Session;
  protected readonly usedKeys: Set<string>;
  protected readonly telemetry: TelemetryStore;
  protected readonly speech;
  protected readonly menus;
  protected readonly pages;
  protected readonly death = createDeathScene();
  protected readonly arena = createArena();
  protected readonly loop = new FixedLoop({ stepMs: TICK_MS, maxSteps: MAX_STEPS });
  protected readonly screens = createScreenMachine((next) => this.enter(next));

  constructor(protected readonly deps: GameDeps) {
    this.session = new Session(deps);
    this.usedKeys = new Set(this.session.save.usedKeys);
    this.telemetry = createTelemetry(deps.storage);
    this.speech = createSpeech({ ...deps, screenToGround: (x, y) => deps.renderer.screenToGround(x, y) });
    const { content, startLevelId, today } = deps;
    this.menus = createMenus({ content, session: this.session, startLevelId, today });
    this.pages = createPageActions({
      ...deps,
      session: this.session,
      menus: this.menus,
      screens: this.screens,
      persist: () => this.persist(),
      begin: (levelId) => this.begin(levelId),
      dress: () => this.dress(),
    });
    this.applySettings();
    this.dress();
    deps.ui.show(this.model('title'));
  }

  get view() {
    return this.session.sim.view;
  }

  get screen(): ScreenState {
    return this.screens.current;
  }

  get canContinue(): boolean {
    return this.session.canContinue;
  }

  get settings(): Readonly<Settings> {
    return this.session.save.settings;
  }

  /** The colours the hero wears, for whoever draws them. */
  get looks() {
    return this.menus.looks();
  }

  /** The worn looks, to the world and to the lantern in the corner. */
  protected dress(): void {
    const looks = this.looks;
    worn.colors = looks;
    this.deps.ui.setGlass?.(looks.glass ?? null);
  }

  protected reach(station: LedgerTab | null): void {
    if (station === this.station) return;
    this.station = station;
    this.deps.ui.setAction?.(station ? { key: 'E', label: t(`station.${station}` as 'station.names') } : null);
  }

  /** After the steps of a frame: level ups first, then the door. */
  protected settle(): void {
    if (this.screens.current !== 'playing' || this.arena.waiting) return;
    const { session } = this;
    // A card picked after the last door would never be used: straight on.
    const theEnd = session.pendingExit !== null && (session.daily !== null || !leadsOn(session, session.pendingExit));
    if (this.view.player.pendingUpgradeChoices.length > 0 && !theEnd) {
      this.screens.go('upgrade');
      this.deps.audio.peak('upgrade');
      return;
    }
    if (session.pendingExit !== null) this.leaveRoom();
  }

  protected offerCards(): void {
    this.deps.ui.show(this.model('upgrade'));
    this.deps.audio.peak('upgrade');
  }

  protected leaveRoom(): void {
    const { session } = this;
    const to = session.pendingExit;
    if (to === null) return;
    if (session.daily) {
      session.pendingExit = null;
      this.menus.finishDaily();
      session.running = false;
      this.screens.go('daily');
      return;
    }
    if (roomDone(session, this.deps.content) > 0) this.deps.audio.play('secret');
    const arrival = walkThrough(session, to, (id) => this.newRun(id, true), () => this.persist());
    if (arrival.kind === 'ending') {
      this.trueEnd = arrival.last;
      this.screens.go('ending');
    } else if (arrival.zone) {
      this.zone = { art: arrival.zone.art, name: t(`zone.${arrival.zone.id}` as 'zone.siginak') };
      this.screens.go('zone');
    } else this.announce();
  }

  protected begin(levelId: string): void {
    this.newRun(levelId);
    this.session.running = true;
    this.screens.go('playing');
    this.announce();
  }

  /** The room's name; before it, once per game, the face of the boss who waits there. */
  protected announce(): void {
    const { session } = this;
    const run = session.daily ? null : session.save.run;
    const boss = this.view.actors.find((a) => a.isBoss && a.alive);
    if (boss && run && !run.met.includes(boss.defId)) {
      run.met.push(boss.defId);
      const { met } = session.save.collection;
      if (!met.includes(boss.defId)) met.push(boss.defId);
      session.write();
      this.screens.go('bossCard');
      return;
    }
    const name = roomName(this.deps.content, session.levelId);
    this.deps.ui.enterRoom(name, { bossMark: session.bossMark, usedKeys: this.usedKeys });
  }

  protected enter(next: ScreenState): void {
    this.loop.reset();
    this.deps.input.setEnabled(next === 'playing');
    if (!KEEPS_MUSIC.has(next)) this.mode = next as AudioMode;
    if (TIMED[next] !== undefined) this.cinematicMs = 0;
    this.deps.ui.show(this.model(next));
  }

  protected model(screen: ScreenState): ScreenModel {
    return screenModel(screen, this.context());
  }

  protected context(): ModelContext {
    const { content, startLevelId } = this.deps;
    const { session, menus, device, zone, trueEnd } = this;
    return { content, startLevelId, session, menus, view: this.view, device, zone, trueEnd };
  }

  /** `walkedIn` keeps what the player toggled: a door is not a new start. */
  protected newRun(levelId: string, walkedIn = false): void {
    this.session.open(levelId);
    this.alpha = 0;
    this.telemetry.newRun();
    this.speech.reset();
    this.arena.reset();
    this.arena.enter(this.view);
    this.loop.reset();
    this.deps.renderer.reset();
    this.reach(null);
    if (!walkedIn) this.deps.input.reset();
    // Forgets held keys; re-arm when already playing (level change).
    this.deps.input.setEnabled(this.screens.current === 'playing');
  }

  protected applySettings(): void {
    const { audio, input, renderer, applyDocument } = this.deps;
    const s = this.settings;
    setLocale(s.language);
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    input.setSneakToggle(s.sneakMode === 'toggle');
    renderer.setOptions?.({ screenShake: s.screenShake, reduceFlashes: s.reduceFlashes });
    this.session.applyModifiers();
    applyDocument?.(s);
  }

  protected persist(): void {
    this.session.save.usedKeys = [...this.usedKeys];
    if (!this.session.running) return;
    this.session.persist();
    this.telemetry.flush();
  }
  protected dispatch(events: SimEvent[]): void {
    if (events.length === 0) return;
    const { renderer, audio, ui } = this.deps;
    const { session } = this;
    const view = this.view;
    renderer.handleEvents(events, view);
    audio.handleEvents(events, view);
    ui.handleEvents(events, view);
    this.telemetry.record(events, view);
    this.speech.observe(events, view);
    if (tally(events, view, session, this.usedKeys) > 0) audio.play('secret');
    const run = session.daily ? null : session.save.run;
    for (const event of events) {
      switch (event.type) {
        case 'checkpoint:reached':
          this.persist();
          break;
        case 'room:exit':
          session.pendingExit = event.to;
          break;
        case 'death':
          if (run && view.actors.some((a) => a.id === event.actorId && a.isBoss)) {
            const tracks = this.arena.won(event.defId, run.shades[session.levelId]);
            if (tracks) run.shades[session.levelId] = tracks;
          }
          break;
        case 'player:died': {
          const killer = view.actors.find((a) => a.id === event.byId);
          this.death.begin(session.levelId, { id: killer?.id ?? null, pos: { ...(killer?.pos ?? event.pos) } });
          if (session.daily) session.save.daily!.deaths++;
          else if (run) {
            run.stats.deaths++;
            if (view.actors.some((a) => a.isBoss && a.alive)) {
              run.shades[session.levelId] = this.arena.fell(run.shades[session.levelId]);
            }
          }
          this.persist();
          this.screens.go('dead');
          audio.die(this.death.speed);
          break;
        }
      }
    }
  }

  protected respawn(): void {
    this.death.end();
    this.deps.renderer.setDeathFade?.(0, null);
    this.newRun(this.session.levelId);
    this.screens.go('playing');
    this.deps.audio.revive();
    this.announce();
  }

}
