/** The three held keys (absorb, draw, mend) as a player works them: press, wait, let go. */
import { dirFromFacing, facingTo } from '../../src/core/angle';
import { distance, type Vec2 } from '../../src/core/math';
import type { Rng } from '../../src/core/rng';
import type { PlayerCommand } from '../../src/sim/contracts/input';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { gaussian, type SkillProfile } from './mind';

type Held =
  | { kind: 'absorb'; aim: Vec2; since: number; ready: number }
  | { kind: 'shoot'; since: number; draw: number; offset: number }
  | { kind: 'mend'; since: number; charges: number };

const ticksOf = (ms: number): number => Math.round((ms * 60) / 1000);

export class Hands {
  private held: Held | null = null;

  constructor(
    private readonly profile: SkillProfile,
    private readonly rng: Rng,
  ) {}

  get busy(): Held['kind'] | null {
    return this.held?.kind ?? null;
  }

  absorb(view: WorldView, aim: Readonly<Vec2>): void {
    this.held = { kind: 'absorb', aim: { ...aim }, since: view.tick, ready: 0 };
  }

  shoot(view: WorldView): void {
    const offset = gaussian(this.rng) * this.profile.aimError;
    this.held = { kind: 'shoot', since: view.tick, draw: this.rng.range(0.75, 1), offset };
  }

  mend(view: WorldView): void {
    this.held = { kind: 'mend', since: view.tick, charges: view.player.mendCharges };
  }

  /** Lets go without the effect. */
  drop(cmd: PlayerCommand): void {
    if (this.held?.kind !== 'mend') cmd.cancel = this.held !== null;
    this.held = null;
  }

  /** Writes the held key into `cmd`; releases when the job is done or hopeless. */
  work(view: WorldView, boss: ActorView | undefined, cmd: PlayerCommand): void {
    const held = this.held;
    if (!held) return;
    const age = view.tick - held.since;
    if (held.kind === 'absorb') {
      cmd.aim = { ...held.aim };
      const shown = view.absorbPreview;
      if (shown?.inRange && shown.hasLineOfSight) held.ready += 1;
      // Releasing takes what is previewed.
      if (held.ready >= ticksOf(this.profile.aimMs)) this.held = null;
      else if (age > 90) this.drop(cmd);
      else cmd.absorb = true;
      return;
    }
    if (held.kind === 'shoot') {
      if (!boss) return this.drop(cmd);
      const flight = distance(view.player.pos, boss.pos) / 18;
      const lead = { x: boss.pos.x + boss.velocity.x * flight, z: boss.pos.z + boss.velocity.z * flight };
      const d = distance(view.player.pos, lead);
      const dir = dirFromFacing(facingTo(view.player.pos, lead) + held.offset);
      cmd.aim = { x: view.player.pos.x + dir.x * d, z: view.player.pos.z + dir.z * d };
      if (view.player.drawFraction >= held.draw) this.held = null;
      else if (age > 90) this.drop(cmd);
      else cmd.shoot = true;
      return;
    }
    // However long the iron takes (a tuning number), plus a second of being knocked about.
    const hold = view.player.action?.id === 'mend' ? ticksOf(view.player.action.durations.windup) + 60 : 90;
    if (view.player.mendCharges < held.charges || age > Math.max(90, hold) || view.player.hp >= view.player.maxHp) this.held = null;
    else cmd.mend = true;
  }
}
