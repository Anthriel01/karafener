/**
 * The run behind the screens: the save, the room being simulated and how it was asked for. It knows
 * nothing about screens.
 */
import { modifiersFor, type ShiftId } from '../content/modifiers';
import type { Locale } from '../content/strings';
import type { ContentIndex } from '../sim/contracts/content';
import { NO_MODIFIERS, type Modifiers } from '../sim/contracts/modifiers';
import type { Simulation } from '../sim/contracts/simulation';
import { createSimulation } from '../sim/createSimulation';
import { createProfile } from '../sim/progression';
import type { Shift } from '../content/levels-next/shifts';
import type { DailyPick } from './daily';
import { destination, LAST_ROOM, roomToOpen } from './route';
import { roomSeed } from './seed';
import { loadSave, newRunSave, SAVE_KEY, writeSave, type RunSave, type SaveData, type SaveStorage } from './save';
import { createVariants } from './variants';

export interface SessionDeps {
  content: ContentIndex;
  storage: () => SaveStorage;
  /** Dice for the room behind the title, and for runs when `newSeed` is not given. */
  seed: number;
  /** A fresh seed for each new game. */
  newSeed?(): number;
  startLevelId: string;
  /** The system asks for less motion: used as the default of a first visit. */
  preferCalm?: boolean;
  /** The browser's language: used until the player picks one. */
  locale?: Locale;
}

export class Session {
  readonly save: SaveData;
  sim: Simulation;
  levelId: string;
  /** True while the sim belongs to the saved run (not the backdrop behind the title). */
  running = false;
  /** Boss health left at the best earlier try, for the notch on its bar. */
  bossMark: number | null = null;
  /** The door taken, until it has been walked through. */
  pendingExit: string | null = null;
  /** Set while "Aynı Gece" is being played: the saved run is left alone. */
  daily: DailyPick | null = null;
  /** The hero has stood in lit light in this room. */
  lit = false;
  /** The yard lamp swallowed on this visit; kept if the yard is finished. */
  lastLamp: Shift | null = null;
  private readonly room: ReturnType<typeof createVariants>;
  /** Conditions this room was entered under. */
  shifts: readonly ShiftId[] = [];
  /** One object for the sim's whole life: a new difficulty takes hold at once. */
  private readonly modifiers: Modifiers = { ...NO_MODIFIERS };

  constructor(private readonly deps: SessionDeps) {
    this.room = createVariants(deps.content);
    const firstVisit = !this.hasStoredSave();
    this.save = loadSave(deps.storage, deps.locale);
    if (firstVisit && deps.preferCalm) {
      this.save.settings.reduceFlashes = true;
      this.save.settings.screenShake = false;
    }
    this.reopen();
    this.levelId = this.savedRoom();
    this.sim = this.createSim();
  }

  readonly has = (id: string): boolean => this.deps.content.levels.has(id);

  get canContinue(): boolean {
    return this.save.run !== null && !this.save.run.profile.completed;
  }

  savedRoom(): string {
    const run = this.save.run;
    return roomToOpen(run?.levelId, run?.beaten ?? [], this.has, this.deps.startLevelId);
  }

  /** A story that ended when fewer rooms existed goes on now that more do. */
  private reopen(): void {
    const run = this.save.run;
    if (!run?.profile.completed || !run.beaten.includes('kandilci') || run.beaten.includes('hayali')) return;
    if (run.levelId === LAST_ROOM) return;
    const next = destination('yaghane', 'end', run.beaten, this.has);
    if (next.kind !== 'room') return;
    run.profile.completed = false;
    run.levelId = next.id;
  }

  /** Where the run is headed: past a door, the room behind it. */
  heading(): string {
    if (this.pendingExit === null) return this.levelId;
    const next = destination(this.levelId, this.pendingExit, this.save.run?.beaten ?? [], this.has);
    return next.kind === 'room' ? next.id : this.levelId;
  }

  write(): void {
    writeSave(this.deps.storage, this.save);
  }

  persist(): void {
    if (!this.running) return;
    if (this.daily) return this.write();
    const run = this.save.run;
    if (!run) return;
    run.profile = this.sim.snapshotProfile();
    // Past an exit, the room and the checkpoint in the profile must name the same place.
    run.levelId = this.heading();
    this.write();
  }

  newRun(start: string): RunSave {
    this.daily = null;
    this.save.run = newRunSave(start, this.deps.newSeed?.() ?? this.deps.seed);
    this.write();
    return this.save.run;
  }

  /** "Yeni gece": the story from the start, with what the hero has learned. */
  newNight(): void {
    const old = this.save.run?.profile ?? createProfile();
    const run = this.newRun(this.deps.startLevelId);
    const { level, xp, upgrades, claimedXp, secrets, seals, deaths, pendingUpgradeChoices } = old;
    run.profile = { ...createProfile(), level, xp, upgrades, claimedXp, secrets, seals, deaths, pendingUpgradeChoices };
    this.write();
  }

  /** Builds the room `levelId` anew. */
  open(levelId: string): void {
    this.levelId = levelId;
    const run = this.save.run;
    if (run && !this.daily) {
      run.attempts[levelId] = (run.attempts[levelId] ?? 0) + 1;
      this.write();
    }
    this.sim = this.createSim();
    this.pendingExit = null;
    this.lit = false;
    this.lastLamp = null;
  }

  /** The difficulty (and this room's conditions) into the object the sim reads. */
  applyModifiers(): void {
    const difficulty = this.daily ? 'gece' : this.save.settings.difficulty;
    Object.assign(this.modifiers, modifiersFor(difficulty, this.shifts));
  }

  private createSim(): Simulation {
    const { content } = this.deps;
    const run = this.daily ? null : this.save.run;
    const profile = run?.profile ?? createProfile();
    this.bossMark = profile.bossBest[this.levelId] ?? null;
    this.shifts = this.daily?.shifts ?? run?.shifts ?? [];
    this.applyModifiers();
    const seed = run
      ? roomSeed(run.seed || this.deps.seed, this.levelId, run.attempts[this.levelId] ?? 0)
      : (this.daily?.seed ?? this.deps.seed);
    const state = { yardLamp: run?.yardLamp, beaten: run?.beaten ?? [], shortcuts: profile.shortcuts };
    return createSimulation({ level: this.room(this.levelId, state), seed, profile, content, modifiers: this.modifiers });
  }

  private hasStoredSave(): boolean {
    try {
      return this.deps.storage().getItem(SAVE_KEY) !== null;
    } catch {
      return false;
    }
  }
}
