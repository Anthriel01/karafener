/** Fights the boss through WorldView + PlayerCommand, the way the profile and style say. */
import { distance, type Vec2 } from '../../src/core/math';
import { createRng, type Rng } from '../../src/core/rng';
import type { ContentIndex } from '../../src/sim/contracts/content';
import { emptyCommand, type PlayerCommand } from '../../src/sim/contracts/input';
import type { LevelDef } from '../../src/sim/contracts/level';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { along, createGeo, dirTo, rotate, type Geo } from './geo';
import { Hands } from './hands';
import { covers, nearest, sources, type Source } from './lights';
import type { Memory } from './mind';
import type { Style } from './style';
import { ThreatReader, type Threat } from './threats';

const REACH_M = 2.0;
const PRESS_EVERY = 7;

export class BossBot {
  private readonly geo: Geo;
  private readonly rng: Rng;
  private readonly threats: ThreatReader;
  private readonly hands: Hands;
  private hesitateUntil = 0;
  private greedUntil = 0;
  private lastThreat: Threat | null = null;
  private knowsDouse: boolean | null = null;

  constructor(
    level: LevelDef,
    private readonly content: ContentIndex,
    private readonly memory: Memory,
    private readonly style: Style,
    seed: number,
  ) {
    this.geo = createGeo(level);
    this.rng = createRng(seed);
    this.threats = new ThreatReader(content, this.geo, memory, this.rng);
    this.hands = new Hands(memory.profile, this.rng);
  }

  step(view: WorldView): PlayerCommand {
    const cmd = emptyCommand();
    const boss = view.actors.find((a) => a.isBoss);
    if (!boss || !view.player.alive) return cmd;
    cmd.aim = { ...boss.pos };
    const threats = this.threats.read(view, boss);
    this.greed(view, threats);
    if (this.style.stance === 'dashing') return this.dashing(view, boss, cmd);
    if (this.style.defends && view.tick >= this.greedUntil) {
      // The degenerate healer does not take the iron off the wound for anything.
      const stubborn = this.style.mend === 'always' && this.hands.busy === 'mend';
      for (const threat of stubborn ? [] : threats) {
        if (threat.fail) return this.blunder(view, boss, cmd);
        const dodge = this.threats.answer(view, boss, threat);
        if (!dodge || (!dodge.move && !dodge.dash)) continue;
        // Feet first; a lamp release on the run still counts, a draw or a mend does not.
        if (this.hands.busy === 'absorb') this.hands.work(view, boss, cmd);
        else this.hands.drop(cmd);
        if (dodge.move) cmd.move = dodge.move;
        cmd.dash = dodge.dash;
        return cmd;
      }
    }
    this.act(view, boss, cmd);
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

  /** A misread: carries on as if nothing were coming, stepping in for one more cut. */
  private blunder(view: WorldView, boss: ActorView, cmd: PlayerCommand): PlayerCommand {
    this.hands.drop(cmd);
    const d = distance(view.player.pos, boss.pos);
    const melee = boss.action !== null && !/oil|lantern|scan|thrust/.test(boss.action.id);
    if (melee && d > 1.7) cmd.move = dirTo(view.player.pos, boss.pos);
    if (this.style.melee && d <= REACH_M) cmd.attack = view.tick % PRESS_EVERY === 0;
    return cmd;
  }

  private dashing(view: WorldView, boss: ActorView, cmd: PlayerCommand): PlayerCommand {
    const away = dirTo(boss.pos, view.player.pos);
    const d = distance(view.player.pos, boss.pos);
    cmd.move = this.geo.open(view.player.pos, rotate(away, d > 2.2 ? Math.PI : Math.PI / 2), 3);
    cmd.dash = view.tick % 8 === 0;
    if (d <= REACH_M) cmd.attack = view.tick % PRESS_EVERY === 0;
    return cmd;
  }

  private walk(view: WorldView, goal: Readonly<Vec2>, cmd: PlayerCommand): void {
    if (distance(view.player.pos, goal) < 0.25) return;
    cmd.move = this.geo.steer(view.player.pos, goal);
  }

  private act(view: WorldView, boss: ActorView, cmd: PlayerCommand): void {
    const player = view.player;
    const profile = this.memory.profile;
    if (view.tick % 30 === 0 && this.rng.next() < profile.noise) this.hesitateUntil = view.tick + 24;
    if (this.hands.busy) {
      this.hands.work(view, boss, cmd);
      if (this.hands.busy !== 'absorb') this.stand(view, boss, cmd);
      // Taking a light: hold the ground, or step closer if the preview says it is out of reach.
      else if (view.absorbPreview && !view.absorbPreview.inRange) this.walk(view, view.absorbPreview.lampPos, cmd);
      return;
    }
    if (view.tick < this.hesitateUntil) return;

    const d = distance(player.pos, boss.pos);
    const opening = this.opening(boss);
    const dark = boss.band < 2;
    const lights = sources(view, this.geo, this.range(player.upgrades));

    if (this.tryDouse(view, boss, d)) return this.hands.work(view, boss, cmd);
    if (this.tryMend(view, boss, cmd, d, opening, lights)) return;
    if (this.tryShadow(view, boss, cmd, d, opening)) return;
    if (this.tryLight(view, boss, cmd, lights, opening)) return;
    if (this.tryArrow(view, boss, cmd, d, dark)) return;
    if (this.style.melee && opening && this.wantsMelee(view, boss, dark)) return this.melee(view, boss, cmd, d);
    this.stand(view, boss, cmd);
  }

  /** A death shadow is worth a detour: an ember and a mend. */
  private tryShadow(view: WorldView, boss: ActorView, cmd: PlayerCommand, d: number, opening: boolean): boolean {
    if (this.style.lamps === 'none' || this.style.stance === 'corner') return false;
    const player = view.player;
    const echo = nearest([...view.echoes], player.pos);
    if (!echo || d <= 2.5) return false;
    if (distance(echo.pos, player.pos) < 5.5 && this.geo.sees(player.pos, echo.pos)) {
      this.hands.absorb(view, echo.pos);
      this.hands.work(view, boss, cmd);
      return true;
    }
    // Shadows are the visible help: a player goes out of their way for every one of them.
    if (!opening || distance(echo.pos, boss.pos) < 3) return false;
    this.walk(view, echo.pos, cmd);
    return true;
  }

  private range(upgrades: readonly string[]): number {
    return this.content.balance.lantern.absorbRange + upgrades.filter((id) => id === 'uzun-kol').length;
  }

  /** No blow is being wound up: recovering, busy with a lamp, staggered or just walking. */
  private opening(boss: ActorView): boolean {
    const action = boss.action;
    return !action || !this.content.attacks.has(action.id) || action.phase === 'recover';
  }

  private wantsMelee(view: WorldView, boss: ActorView, dark: boolean): boolean {
    if (this.style.stance === 'corner') return distance(view.player.pos, boss.pos) <= 2.8;
    if (this.style.stance === 'hiding') return dark || boss.burning === true;
    if (this.style.stance === 'circle') return distance(view.player.pos, boss.pos) <= 2.8;
    return true;
  }

  private melee(view: WorldView, boss: ActorView, cmd: PlayerCommand, d: number): void {
    if (d > REACH_M - 0.25) this.walk(view, boss.pos, cmd);
    if (d <= REACH_M) cmd.attack = view.tick % PRESS_EVERY === 0;
  }

  /** The burning boss is the last lamp: swallow him while he reels. */
  private tryDouse(view: WorldView, boss: ActorView, d: number): boolean {
    if (!boss.absorbable || this.style.lamps === 'none') return false;
    // Learned by being there: some do not think of it the first time.
    this.knowsDouse ??=
      (this.memory.seen.get('douse') ?? 0) > 0 || this.rng.next() < { novice: 0.4, average: 0.7, expert: 0.95 }[this.memory.profile.id];
    if (!this.knowsDouse || d > this.range(view.player.upgrades) - 0.3 || !this.geo.sees(view.player.pos, boss.pos)) {
      return false;
    }
    this.memory.seen.set('douse', 1);
    this.hands.absorb(view, boss.pos);
    return true;
  }

  private tryMend(
    view: WorldView,
    boss: ActorView,
    cmd: PlayerCommand,
    d: number,
    opening: boolean,
    lights: Source[],
  ): boolean {
    const player = view.player;
    if (this.style.mend === 'never' || player.mendCharges <= 0) return false;
    const at = this.style.mend === 'always' ? player.maxHp - 1 : this.memory.profile.mendBelow;
    if (player.hp > at) return false;
    if (player.embers < 1) {
      const source = nearest(lights.filter((s) => s.reach), player.pos) ?? nearest(lights, player.pos);
      if (!source) return false;
      if (source.reach) this.hands.absorb(view, source.pos);
      else this.walk(view, along(source.pos, dirTo(source.pos, player.pos), 4.5), cmd);
      this.hands.work(view, boss, cmd);
      return true;
    }
    const busyElsewhere = !boss.burning && (boss.action?.id === 'relight' || boss.action?.id === 'stagger');
    const safe = opening && (d > 4.5 || busyElsewhere);
    if (safe || this.style.mend === 'always' || (view.tick % 60 === 0 && this.rng.next() < this.memory.profile.noise)) {
      this.hands.mend(view);
      this.hands.work(view, boss, cmd);
      return true;
    }
    if (d < 5) {
      cmd.move = this.geo.open(player.pos, dirTo(boss.pos, player.pos), 2);
      return true;
    }
    return false;
  }

  private tryLight(view: WorldView, boss: ActorView, cmd: PlayerCommand, lights: Source[], opening: boolean): boolean {
    if (this.style.lamps === 'none') return false;
    const player = view.player;
    const hungry = this.style.lamps === 'all' || player.embers < 2;
    const lighting = boss.burning ? [] : lights.filter((s) => covers(this.geo, s, boss));
    const reachable = lights.filter((s) => s.reach);
    const pick = nearest(lighting.filter((s) => s.reach), boss.pos) ?? (hungry ? nearest(reachable, player.pos) : null);
    if (pick) {
      this.hands.absorb(view, pick.pos);
      this.hands.work(view, boss, cmd);
      return true;
    }
    // Go to the lamp that shields him, or to any lamp when the lantern is empty.
    const want = nearest(lighting, player.pos) ?? (player.embers === 0 ? nearest(lights, player.pos) : null);
    if (!want || this.style.stance === 'corner' || this.style.stance === 'circle' || !opening) return false;
    this.walk(view, along(want.pos, dirTo(want.pos, boss.pos), 4.5), cmd);
    return true;
  }

  private tryArrow(view: WorldView, boss: ActorView, cmd: PlayerCommand, d: number, dark: boolean): boolean {
    const player = view.player;
    if (!this.style.arrows || player.embers < 1 || d > 12 || !this.geo.sees(player.pos, boss.pos)) return false;
    const only = !this.style.melee;
    // Keep one back for the wound.
    const reserve = !only && player.mendCharges > 0 && player.hp < player.maxHp ? 1 : 0;
    if (player.embers <= reserve) return false;
    if (!dark && !(only && this.rng.next() < 0.01)) return false;
    const far = only || this.style.stance === 'corner' ? d > 1.5 : d > 4;
    if (!far || !this.opening(boss)) return false;
    this.hands.shoot(view);
    this.hands.work(view, boss, cmd);
    return true;
  }

  /** Where to wait for the next opening. */
  private stand(view: WorldView, boss: ActorView, cmd: PlayerCommand): void {
    if (this.hands.busy === 'mend') return;
    const player = view.player;
    const size = this.geo.level.size;
    if (this.style.stance === 'corner') {
      const corner = { x: 1.2, z: size.d - 1.2 };
      return this.walk(view, corner, cmd);
    }
    const pillar = this.geo.level.blockers.find((b) => b.height === 'high')?.rect;
    if (this.style.stance === 'circle' && pillar) {
      const c = { x: pillar.x + pillar.w / 2, z: pillar.z + pillar.d / 2 };
      const behind = along(c, dirTo(boss.pos, c), 2);
      return this.walk(view, behind, cmd);
    }
    const d = distance(player.pos, boss.pos);
    const keep = this.style.stance === 'hiding' ? 6 : this.style.melee ? 3.8 : 6;
    let away = dirTo(boss.pos, player.pos);
    // Drift back towards the middle rather than into a corner.
    const centre = { x: size.w / 2, z: size.d / 2 };
    if (distance(player.pos, centre) > 6) {
      const inward = dirTo(player.pos, centre);
      away = { x: (away.x + inward.x) / 2, z: (away.z + inward.z) / 2 };
    }
    if (d < keep - 0.5) cmd.move = this.geo.open(player.pos, away, 1.5);
    else if (d > keep + 1) cmd.move = this.geo.steer(player.pos, boss.pos);
  }
}
