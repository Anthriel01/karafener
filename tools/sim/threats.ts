/**
 * Defence. Every boss attack has one right answer (V0-CONTENT table); the bot gives it from its
 * reaction time on, unless the learning roll says this is one it gets wrong.
 */
import { angleDiff, dirFromFacing, facingTo } from '../../src/core/angle';
import { distance, type Vec2 } from '../../src/core/math';
import type { Rng } from '../../src/core/rng';
import type { AttackDef, ContentIndex } from '../../src/sim/contracts/content';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { dirTo, PLAYER_RADIUS, rotate, type Geo } from './geo';
import { hitChance, type Memory } from './mind';

export interface Threat {
  id: string;
  attack: AttackDef;
  /** Tick the telegraph started. */
  start: number;
  noticeTick: number;
  noticed: boolean;
  fail: boolean;
  /** Ground the danger is tied to (oil patch, lantern mark), fixed when first known. */
  spot: Vec2 | null;
  expires: number;
}

export interface Dodge {
  /** Unit direction; null stands still. */
  move: Vec2 | null;
  dash: boolean;
}

const ticksOf = (ms: number): number => Math.round((ms * 60) / 1000);
const RUN = 4.2;
const MARGIN = 0.2;

export class ThreatReader {
  private threats: Threat[] = [];
  private lastId = '';
  private lastElapsed = 0;

  constructor(
    private readonly content: ContentIndex,
    private readonly geo: Geo,
    private readonly memory: Memory,
    private readonly rng: Rng,
  ) {}

  /** Watches the boss body and returns the threats noticed and still live, newest first. */
  read(view: WorldView, boss: ActorView): Threat[] {
    const action = boss.action;
    const id = action && this.content.attacks.has(action.id) ? action.id : '';
    if (id !== '' && action && (id !== this.lastId || action.elapsedMs < this.lastElapsed)) this.begin(view, id);
    this.lastId = id;
    this.lastElapsed = action?.elapsedMs ?? 0;

    for (const threat of this.threats) {
      if (!threat.noticed && view.tick >= threat.noticeTick) this.notice(threat);
      const active = threat.start + ticksOf(threat.attack.windupMs);
      // The oil lands where the boss believed you stood when the cast went off.
      if (threat.id === 'kandilci-oil' && !threat.spot && view.tick >= active) {
        threat.spot = { ...(boss.lastKnown ?? view.player.pos) };
      }
      // A swing that stops early (stagger, death) stops being a threat; things in the world do not.
      const lingers = threat.id === 'kandilci-oil' || threat.id === 'kandilci-lantern';
      if (!lingers && id !== threat.id && view.tick > threat.start + 2) threat.expires = view.tick;
    }
    this.threats = this.threats.filter((t) => view.tick < t.expires);
    return this.threats.filter((t) => t.noticed).reverse();
  }

  private begin(view: WorldView, id: string): void {
    const attack = this.content.attacks.get(id);
    const start = view.tick;
    const delay = this.memory.profile.reactionMs * this.rng.range(0.85, 1.25);
    const end =
      id === 'kandilci-oil'
        ? attack.windupMs + 1000
        : id === 'kandilci-lantern'
          ? attack.windupMs + 1100
          : attack.windupMs + attack.activeMs;
    this.threats.push({
      id,
      attack,
      start,
      noticeTick: start + ticksOf(delay),
      noticed: false,
      fail: false,
      spot: null,
      expires: start + ticksOf(end) + 2,
    });
  }

  private notice(threat: Threat): void {
    threat.noticed = true;
    threat.fail = this.rng.next() < hitChance(this.memory, threat.id);
    this.memory.seen.set(threat.id, (this.memory.seen.get(threat.id) ?? 0) + 1);
  }

  /** The correct answer, or null when this threat does not ask for anything right now. */
  answer(view: WorldView, boss: ActorView, threat: Threat): Dodge | null {
    switch (threat.attack.id) {
      case 'kandilci-oil':
        return threat.spot ? this.leave(view, threat.spot, 1.8 + PLAYER_RADIUS + MARGIN) : null;
      case 'kandilci-lantern':
        return this.lantern(view, boss, threat);
      case 'kandilci-scan':
        return this.cover(view, boss, threat);
      default:
        break;
    }
    const shape = threat.attack.shape;
    if (shape.kind === 'line') return this.sidestep(view, boss, threat, shape.width);
    const range = shape.kind === 'arc' ? shape.range : shape.kind === 'circle' ? shape.radius : 3;
    return this.retreat(view, boss, threat, range + PLAYER_RADIUS + MARGIN);
  }

  /** Milliseconds left before the blow lands. */
  private left(view: WorldView, threat: Threat): number {
    return threat.attack.windupMs - (view.tick - threat.start) * (1000 / 60);
  }

  /** Walk out if there is time; otherwise step through it with the invulnerable frames on the blow. */
  private escape(view: WorldView, threat: Threat, dir: Vec2, need: number): Dodge {
    const open = this.geo.open(view.player.pos, dir, Math.max(1.2, need));
    const left = this.left(view, threat);
    if ((need / RUN) * 1000 < left - 40) return { move: open, dash: false };
    return { move: open, dash: left <= 90 };
  }

  private retreat(view: WorldView, boss: ActorView, threat: Threat, reach: number): Dodge | null {
    const d = distance(view.player.pos, boss.pos);
    if (d > reach) return { move: null, dash: false };
    return this.escape(view, threat, dirTo(boss.pos, view.player.pos), reach - d);
  }

  private sidestep(view: WorldView, boss: ActorView, threat: Threat, width: number): Dodge | null {
    const f = dirFromFacing(boss.facing);
    const x = view.player.pos.x - boss.pos.x;
    const z = view.player.pos.z - boss.pos.z;
    const side = x * f.z - z * f.x;
    const need = width / 2 + PLAYER_RADIUS + MARGIN - Math.abs(side);
    if (need <= 0) return { move: null, dash: false };
    const away = side >= 0 ? { x: f.z, z: -f.x } : { x: -f.z, z: f.x };
    return this.escape(view, threat, away, need);
  }

  private leave(view: WorldView, spot: Vec2, radius: number): Dodge {
    const d = distance(view.player.pos, spot);
    if (d >= radius) return { move: null, dash: false };
    const dir = d > 0.05 ? dirTo(spot, view.player.pos) : { x: 1, z: 0 };
    return { move: this.geo.open(view.player.pos, dir, radius - d + 0.4), dash: false };
  }

  private lantern(view: WorldView, boss: ActorView, threat: Threat): Dodge | null {
    const flying = view.projectiles.some((p) => p.defId === 'kandilci-lantern');
    if (!flying && view.tick > threat.start + ticksOf(threat.attack.windupMs) + 2) return null;
    threat.spot ??= { ...view.player.pos };
    if (distance(view.player.pos, threat.spot) >= 1.75) return { move: null, dash: false };
    const line = dirTo(boss.pos, threat.spot);
    return { move: this.geo.open(view.player.pos, rotate(line, Math.PI / 2), 1.8), dash: false };
  }

  /** Behind a cauldron; with none in reach, step through the beam as it arrives. */
  private cover(view: WorldView, boss: ActorView, threat: Threat): Dodge | null {
    const me = view.player.pos;
    const safe = !this.geo.sees(boss.pos, me) || distance(me, boss.pos) > 9.5;
    if (safe) return { move: null, dash: false };
    let best: Vec2 | null = null;
    for (const blocker of this.geo.level.blockers) {
      if (blocker.height !== 'high') continue;
      const c = { x: blocker.rect.x + blocker.rect.w / 2, z: blocker.rect.z + blocker.rect.d / 2 };
      const p = { x: c.x + dirTo(boss.pos, c).x * 2, z: c.z + dirTo(boss.pos, c).z * 2 };
      if (this.geo.sees(boss.pos, p) || distance(me, p) > 6) continue;
      if (!best || distance(me, p) < distance(me, best)) best = p;
    }
    // Angle still to be turned before the beam reaches the player (it sweeps with rising facing).
    const gap = angleDiff(boss.facing, facingTo(boss.pos, me));
    const near = boss.action?.phase === 'active' && gap > -0.05 && gap < 0.28;
    const move = best ? this.geo.steer(me, best) : dirTo(boss.pos, me);
    return { move, dash: near };
  }
}
