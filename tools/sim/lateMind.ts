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
import type { Memory } from './mind';
import { ThreatReader, type Threat } from './threats';

export const REACH_M = 1.9;
const PRESS_EVERY = 7;

export abstract class LateBot {
  protected readonly geo: Geo;
  protected readonly rng: Rng;
  protected readonly hands: Hands;
  private readonly threats: ThreatReader;
  private readonly nav;
  private hesitateUntil = 0;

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
    for (const threat of this.threats.read(view, boss)) {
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
