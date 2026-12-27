/**
 * What the Çancı and Hayalî bots share: the same hands, reaction times and learning roll as the
 * Kandilci bot, and a nav grid that opens when a curtain tears.
 */
import { distance, type Vec2 } from '../../src/core/math';
import { createRng, type Rng } from '../../src/core/rng';
import type { ContentIndex } from '../../src/sim/contracts/content';
import type { SimEvent } from '../../src/sim/contracts/events';
import { emptyCommand, type PlayerCommand } from '../../src/sim/contracts/input';
import type { LevelDef } from '../../src/sim/contracts/level';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { createNavService } from '../../src/sim/nav';
import { createGeo, dirTo, PLAYER_RADIUS, rotate, type Geo } from './geo';
import { Hands } from './hands';
import { hitChance, type Memory, type ProfileId } from './mind';
import { ThreatReader, type Threat } from './threats';

export const REACH_M = 1.9;
const PRESS_EVERY = 7;
/** The room's lesson, seen for the first time: who thinks of it (as with swallowing a burning Kandilci). */
const THINKS_OF_IT: Record<ProfileId, number> = { novice: 0.4, average: 0.7, expert: 0.95 };

export abstract class LateBot {
  protected readonly geo: Geo;
  protected readonly rng: Rng;
  protected readonly hands: Hands;
  private readonly threats: ThreatReader;
  private readonly nav;
  private hesitateUntil = 0;
  private greedUntil = 0;
  private lastThreat: Threat | null = null;
  private insight: boolean | null = null;
  private readonly since = new Map<string, number>();

  constructor(
    protected readonly level: LevelDef,
    protected readonly content: ContentIndex,
    protected readonly memory: Memory,
    seed: number,
  ) {
    this.geo = createGeo(level);
    this.nav = createNavService(level);
    this.rng = createRng(seed);
    this.threats = new ThreatReader(content, this.geo, memory, this.rng);
    this.hands = new Hands(memory.profile, this.rng);
  }

  /** What the player heard and saw happen this tick. */
  hear(events: readonly SimEvent[], _view: WorldView): void {
    for (const event of events) if (event.type === 'screen:torn') this.nav.openScreen?.(event.screenId);
  }

  step(view: WorldView): PlayerCommand {
    const cmd = emptyCommand();
    const boss = view.actors.find((a) => a.isBoss);
    if (!boss || !view.player.alive) return cmd;
    cmd.aim = { ...boss.pos };
    const threats = this.threats.read(view, boss);
    this.greed(view, threats);
    for (const threat of view.tick < this.greedUntil ? [] : threats) {
      if (threat.fail) continue;
      if (this.defend(view, boss, threat, cmd)) return cmd;
    }
    if (this.reflex(view, boss, cmd)) return cmd;
    if (view.tick % 30 === 0 && this.rng.next() < this.memory.profile.noise) this.hesitateUntil = view.tick + 24;
    if (this.hands.busy) {
      this.hands.work(view, boss, cmd);
      if (this.hands.busy === 'absorb' && view.absorbPreview && !view.absorbPreview.inRange) {
        this.walk(view, view.absorbPreview.lampPos, cmd);
      }
      return cmd;
    }
    if (view.tick >= this.hesitateUntil) this.act(view, boss, cmd);
    return cmd;
  }

  /** Sometimes the combo already going matters more than the telegraph. */
  private greed(view: WorldView, threats: Threat[]): void {
    const newest = threats[0] ?? null;
    if (newest && newest !== this.lastThreat) {
      const swinging = view.player.action?.id.startsWith('dagger');
      if (swinging && this.rng.next() < this.memory.profile.greed) this.greedUntil = view.tick + 18;
    }
    this.lastThreat = newest;
  }

  /** A tell that is not a swing (a ring, a shadow): got wrong as often as an attack seen as many times. */
  protected misreads(id: string): boolean {
    const fail = this.rng.next() < hitChance(this.memory, id);
    this.memory.seen.set(id, (this.memory.seen.get(id) ?? 0) + 1);
    return fail;
  }

  /**
   * Whether this attempt goes about it the right way. A player who has not found the trick yet
   * rolls again each attempt; once used (`learned`), it is remembered.
   */
  protected knows(trick: string): boolean {
    this.insight ??= (this.memory.seen.get(trick) ?? 0) > 0 || this.rng.next() < THINKS_OF_IT[this.memory.profile.id];
    return this.insight;
  }

  protected learned(trick: string): void {
    this.memory.seen.set(trick, 1);
  }

  /** An opening that is on screen is acted on only a reaction time after it appears. */
  protected noticed(view: WorldView, what: string, showing: boolean): boolean {
    if (!showing) {
      this.since.delete(what);
      return false;
    }
    const first = this.since.get(what) ?? view.tick;
    this.since.set(what, first);
    return ((view.tick - first) * 1000) / 60 >= this.memory.profile.reactionMs;
  }

  /** The tell of one of this boss's own attacks. True when the command is spent on it. */
  protected defend(view: WorldView, boss: ActorView, threat: Threat, cmd: PlayerCommand): boolean {
    const dodge = this.threats.answer(view, boss, threat);
    if (!dodge || (!dodge.move && !dodge.dash)) return false;
    if (this.hands.busy !== 'absorb') this.hands.drop(cmd);
    else this.hands.work(view, boss, cmd);
    if (dodge.move) cmd.move = dodge.move;
    cmd.dash = dodge.dash;
    return true;
  }

  /** Dangers that are not a boss swing. */
  protected reflex(_view: WorldView, _boss: ActorView, _cmd: PlayerCommand): boolean {
    return false;
  }

  protected abstract act(view: WorldView, boss: ActorView, cmd: PlayerCommand): void;

  /** A one-off chance to get something wrong, drawn from the same curve as the attacks. */
  protected fumbles(chance = this.memory.profile.noise): boolean {
    return this.rng.next() < chance;
  }

  protected walk(view: WorldView, goal: Readonly<Vec2>, cmd: PlayerCommand, quiet = false): void {
    const from = view.player.pos;
    if (distance(from, goal) < 0.25) return;
    const path = this.nav.findPath(from, goal, PLAYER_RADIUS);
    let next = path?.[0] ?? goal;
    if (path && path.length > 1 && distance(from, next) < 0.3) next = path[1]!;
    cmd.move = dirTo(from, next);
    cmd.sneak = quiet;
  }

  protected strike(view: WorldView, pos: Readonly<Vec2>, cmd: PlayerCommand): void {
    cmd.aim = { ...pos };
    if (distance(view.player.pos, pos) <= REACH_M) cmd.attack = view.tick % PRESS_EVERY === 0;
  }

  protected away(view: WorldView, from: Readonly<Vec2>, turn = 0): Vec2 {
    return this.geo.open(view.player.pos, rotate(dirTo(from, view.player.pos), turn), 1.8);
  }

  /** No blow is being wound up. */
  protected opening(boss: ActorView): boolean {
    const action = boss.action;
    return !action || !this.content.attacks.has(action.id) || action.phase === 'recover';
  }

  /** Cauterise with a safe moment in hand; true when doing it. */
  protected tryMend(view: WorldView, boss: ActorView, cmd: PlayerCommand, safe: boolean): boolean {
    const player = view.player;
    if (player.mendCharges <= 0 || player.hp > this.memory.profile.mendBelow || player.embers < 1 || !safe) return false;
    this.hands.mend(view);
    this.hands.work(view, boss, cmd);
    return true;
  }
}
