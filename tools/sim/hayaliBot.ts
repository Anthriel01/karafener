/**
 * Plays Hayalî the way its lesson asks: cut its strings by swallowing the lamp behind it, mind what
 * the shadow was taught, cross the cloth when it billows; at the end, stab the shadow out of the dark.
 */
import { distance, type Vec2 } from '../../src/core/math';
import type { PlayerCommand } from '../../src/sim/contracts/input';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { dirTo } from './geo';
import { LateBot, REACH_M } from './lateMind';
import { nearest } from './lights';
import type { Threat } from './threats';

const LINE_Z = 9;
const ABSORB_M = 5.6;

export class HayaliBot extends LateBot {
  private shadowSeen: string | null = null;
  private shadowFail = false;

  protected override defend(view: WorldView, boss: ActorView, threat: Threat, cmd: PlayerCommand): boolean {
    switch (threat.attack.id) {
      case 'hayali-swallow': {
        const theirs = Math.sign(boss.pos.z - LINE_Z);
        if (Math.sign(view.player.pos.z - LINE_Z) !== theirs) return false;
        // Past the nearest way across, with a shadow step for the last of it.
        const way = this.way(view, view.player.pos);
        this.hands.drop(cmd);
        this.walk(view, { x: way.x, z: LINE_Z - theirs * 1.5 }, cmd);
        cmd.dash = distance(view.player.pos, way) < 2.2;
        return true;
      }
      case 'hayali-swap':
      case 'hayali-puppets':
        return false;
      default:
        return super.defend(view, boss, threat, cmd);
    }
  }

  private way(view: WorldView, from: Readonly<Vec2>): Vec2 {
    const cloths = (view.screens ?? []).filter((s) => s.kind === 'perde');
    const x0 = Math.min(...cloths.map((s) => s.rect.x));
    const x1 = Math.max(...cloths.map((s) => s.rect.x + s.rect.w));
    const ways = [x0 - 0.8, x1 + 0.8, ...cloths.filter((s) => s.torn).map((s) => s.rect.x + s.rect.w / 2)];
    return nearest(ways.map((x) => ({ pos: { x, z: LINE_Z } })), from)!.pos;
  }

  /** The shadow's blade, and the puppets' clubs. */
  protected override reflex(view: WorldView, _boss: ActorView, cmd: PlayerCommand): boolean {
    const me = view.player.pos;
    const shadow = view.shadowStage?.shadow;
    const swing = shadow?.action;
    if (shadow && swing && swing.phase === 'windup') {
      const mark = `${Math.round((view.tick - (swing.elapsedMs * 60) / 1000) / 4)}`;
      if (mark !== this.shadowSeen) {
        this.shadowSeen = mark;
        this.shadowFail = this.misreads('hayali-shadow');
      }
      const seen = swing.elapsedMs >= this.memory.profile.reactionMs;
      if (seen && !this.shadowFail && distance(shadow.pos, me) < 2.2) {
        cmd.move = this.away(view, shadow.pos);
        return true;
      }
    }
    for (const puppet of view.actors) {
      if (!puppet.alive || puppet.isBoss || puppet.dissolved) continue;
      const d = distance(puppet.pos, me);
      if (d > 2.4) continue;
      if (puppet.action?.id === 'guard-strike' && puppet.action.phase === 'windup' && !this.fumbles()) {
        cmd.move = this.away(view, puppet.pos);
        return true;
      }
      if (d <= REACH_M) {
        this.strike(view, puppet.pos, cmd);
        return true;
      }
    }
    return false;
  }

  protected override act(view: WorldView, boss: ActorView, cmd: PlayerCommand): void {
    const player = view.player;
    const stage = view.shadowStage;
    const echo = view.echoes.find((e) => e.id === 'finale:shadow');
    if (echo) return this.take(view, boss, echo.pos, cmd);
    const d = distance(player.pos, boss.pos);
    if (this.noticed(view, 'stagger', boss.action?.id === 'stagger')) {
      this.learned('strings');
      if (d > REACH_M - 0.3 || !this.clearTo(view, boss.pos)) this.walk(view, boss.pos, cmd);
      this.strike(view, boss.pos, cmd);
      return;
    }
    if (this.tryMend(view, boss, cmd, this.opening(boss) && d > 4.5)) return;
    if (boss.phase >= 2) return this.tangle(view, boss, cmd);

    // Not having thought of the strings, it leaves the lamp behind him alone and only trades.
    const trick = this.knows('strings');
    const behind = this.noticed(view, 'backlight', !!stage?.backlightLampId) && trick;
    const lamp = behind ? view.lamps.find((l) => l.id === stage!.backlightLampId) : null;
    if (lamp) return this.take(view, boss, lamp.pos, cmd);
    // Nothing to cut: punish a recovery, else wait in the light-free middle distance.
    if ((d < 3 || !trick) && this.opening(boss) && this.clearTo(view, boss.pos)) {
      if (d > REACH_M - 0.3) this.walk(view, boss.pos, cmd);
      return this.strike(view, boss.pos, cmd);
    }
    // Without the trick the only way to hurt it is to go there, cloth or no cloth.
    if (!trick) {
      if (this.opening(boss)) this.walk(view, boss.pos, cmd);
      return;
    }
    if (d < 3.5) cmd.move = this.away(view, boss.pos, 0.5);
    else if (d > 6 && this.opening(boss)) this.walk(view, boss.pos, cmd);
  }

  private clearTo(view: WorldView, pos: Readonly<Vec2>): boolean {
    const crosses = Math.sign(pos.z - LINE_Z) !== Math.sign(view.player.pos.z - LINE_Z);
    return !crosses && this.geo.sees(view.player.pos, pos);
  }

  /** Walks within reach of a light (or the last shadow) and swallows it. */
  private take(view: WorldView, boss: ActorView, pos: Readonly<Vec2>, cmd: PlayerCommand): void {
    if (distance(view.player.pos, pos) > ABSORB_M) return this.walk(view, pos, cmd);
    this.hands.absorb(view, pos);
    this.hands.work(view, boss, cmd);
  }

  /** The last act: be taught nothing new, and come at the frozen shadow out of the dark. */
  private tangle(view: WorldView, boss: ActorView, cmd: PlayerCommand): void {
    const player = view.player;
    const shadow = view.shadowStage?.shadow;
    const lit = view.lamps.find((l) => l.lit);
    if (player.band > 0) {
      // A full lantern gives the thief away: spend it.
      if (player.lanternExposed && player.embers > 0) {
        this.hands.shoot(view);
        this.hands.work(view, boss, cmd);
        return;
      }
      if (lit) return this.take(view, boss, lit.pos, cmd);
      return;
    }
    if (!shadow) {
      // Show it something to hold.
      const lamp = nearest([...view.lamps], player.pos);
      if (lamp) this.walk(view, lamp.pos, cmd);
      return;
    }
    if (distance(player.pos, shadow.pos) > 1.3) return this.walk(view, shadow.pos, cmd);
    cmd.move = distance(player.pos, shadow.pos) > 0.8 ? dirTo(player.pos, shadow.pos) : { x: 0, z: 0 };
    this.strike(view, shadow.pos, cmd);
  }
}
