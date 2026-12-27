/**
 * Plays Çancı the way its lesson asks: stay quiet, ring a bell to say where you are not, cut while it
 * reels, freeze when it listens, step through the rings.
 */
import { distance, type Vec2 } from '../../src/core/math';
import type { SimEvent } from '../../src/sim/contracts/events';
import type { BellView } from '../../src/sim/contracts/sound';
import type { PlayerCommand } from '../../src/sim/contracts/input';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { dirTo } from './geo';
import { LateBot, REACH_M } from './lateMind';
import { nearest } from './lights';
import type { Threat } from './threats';

const DASH_WINDOW_M = 0.7;

export class CanciBot extends LateBot {
  private rings: { pos: Vec2; at: number; speed: number; radius: number; fail: boolean }[] = [];
  private dazedUntil = 0;

  override hear(events: readonly SimEvent[], view: WorldView): void {
    super.hear(events, view);
    for (const e of events) {
      if (e.type === 'wave:started') {
        this.rings.push({ pos: e.pos, at: view.tick, speed: e.speed, radius: e.radius, fail: this.misreads('canci-ring') });
      } else if (e.type === 'boss:mechanic' && e.mechanicId === 'bell-bait') {
        this.dazedUntil = e.stage === 'start' ? view.tick + 600 : 0;
        if (e.stage === 'start') this.learned('bell');
      }
    }
  }

  protected override reflex(view: WorldView, _boss: ActorView, cmd: PlayerCommand): boolean {
    const me = view.player.pos;
    this.rings = this.rings.filter((r) => ((view.tick - r.at) / 60) * r.speed < r.radius);
    for (const ring of this.rings) {
      const gap = distance(ring.pos, me) - 0.35 - ((view.tick - ring.at) / 60) * ring.speed;
      if (ring.fail || gap < 0 || gap > DASH_WINDOW_M) continue;
      cmd.dash = true;
      cmd.move = dirTo(ring.pos, me);
      return true;
    }
    return false;
  }

  protected override defend(view: WorldView, boss: ActorView, threat: Threat, cmd: PlayerCommand): boolean {
    switch (threat.attack.id) {
      case 'canci-listen':
        // Freeze; a hammer blow on the way covers one move, but standing still needs no luck.
        this.hands.drop(cmd);
        return boss.action?.phase !== 'recover';
      case 'canci-wave':
      case 'canci-toll':
      case 'canci-strike':
        return false;
      default:
        return super.defend(view, boss, threat, cmd);
    }
  }

  protected override act(view: WorldView, boss: ActorView, cmd: PlayerCommand): void {
    const player = view.player;
    const d = distance(player.pos, boss.pos);
    if (this.noticed(view, 'daze', view.tick < this.dazedUntil)) {
      // Reeling: run in and cut.
      if (d > REACH_M - 0.2) this.walk(view, boss.pos, cmd);
      this.strike(view, boss.pos, cmd);
      return;
    }
    const quietAndFar = d > 5 && this.opening(boss);
    if (this.tryMend(view, boss, cmd, quietAndFar)) return;
    if (player.embers < 1 || (player.hp <= this.memory.profile.mendBelow && player.embers < 2)) {
      const lamp = nearest(view.lamps.filter((l) => l.lit), player.pos);
      if (lamp) {
        if (distance(player.pos, lamp.pos) < 5.5) {
          this.hands.absorb(view, lamp.pos);
          this.hands.work(view, boss, cmd);
          return;
        }
        this.walk(view, lamp.pos, cmd, true);
        return;
      }
    }
    // Not having thought of the bells, it goes for him while he is between blows.
    if (!this.knows('bell')) {
      if (!this.opening(boss)) return;
      if (d > REACH_M - 0.2) this.walk(view, boss.pos, cmd);
      return this.strike(view, boss.pos, cmd);
    }
    const bell = this.pickBell(view, boss);
    if (bell) return this.ring(view, boss, bell, cmd);
    // Every bell is cracked: keep away, quietly, until one is whole.
    if (d < 4) {
      cmd.move = this.away(view, boss.pos, 0.6);
      cmd.sneak = d > 2.5;
    }
  }

  /** A whole bell, the farther from the boss the longer the walk it buys. */
  private pickBell(view: WorldView, boss: ActorView): BellView | null {
    const whole = (view.bells ?? []).filter((b) => b.crackedMs <= 0);
    const cost = (b: BellView) => distance(view.player.pos, b.pos) - 0.5 * distance(boss.pos, b.pos);
    return whole.sort((a, b) => cost(a) - cost(b))[0] ?? null;
  }

  private ring(view: WorldView, boss: ActorView, bell: BellView, cmd: PlayerCommand): void {
    const player = view.player;
    const d = distance(player.pos, bell.pos);
    const rushing = distance(boss.pos, bell.pos) < 3 && boss.action?.id === 'canci-strike';
    if (rushing) return;
    if (d <= 1.6) return this.strike(view, bell.pos, cmd);
    // With embers to spare an arrow rings it from across the room.
    if (player.embers >= 2 && d > 4 && d < 11 && this.geo.sees(player.pos, bell.pos) && view.tick % 90 === 0) {
      cmd.aim = { ...bell.pos };
      this.hands.shoot(view);
      this.hands.work(view, { ...boss, pos: bell.pos, velocity: { x: 0, z: 0 } }, cmd);
      return;
    }
    this.walk(view, bell.pos, cmd, distance(player.pos, boss.pos) < 8);
  }
}
