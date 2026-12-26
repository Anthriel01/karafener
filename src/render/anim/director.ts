/**
 * Turns a body's sim state into a pose. Priority: death (after the takedown recoil) > sim action >
 * one-shot reaction > arrow draw > locomotion. Every change of state is inertialised from the pose on screen, and feeding a
 * zero time step (hitstop) freezes everything.
 */
import type { CharacterAnimSet, ClipDef } from '../../content/animsets/data/define';
import { balance } from '../../content/balance';
import type { AttackShape } from '../../sim/contracts/content';
import type { ActionView } from '../../sim/contracts/view';
import type { ClipLibrary } from './clips';
import { legHeading, mixGait, type GaitMix, type Heading } from './locomotion';
import { applyOffset, captureOffset, copyPose, createPose, decayWeight, descendantMask, keepTorsoAim, mixPose, type Pose } from './pose';
import { warpTime } from './timewarp';

export interface BodyAnimInput {
  alive: boolean;
  action: ActionView | null;
  /** Shape of the AttackDef behind `action`, when it is one. */
  attackShape: AttackShape['kind'] | null;
  /** Ground speed, m/s. */
  speed: number;
  /** Travel direction minus facing, (-π, π]. */
  moveAngle: number;
  sneaking: boolean;
  drawFraction: number;
  /** Level the weapon at a visible threat (alerted and able to parry). */
  guard: boolean;
  /** Cycle position of the footwork, so the arms swing with the legs. */
  gaitPhase?: number;
  /** The feet step backwards. */
  gaitBack?: boolean;
}

const RECOVER_FADE_MS = 150;

interface Layer {
  def: ClipDef;
  /** Seconds into the clip. */
  time: number;
  key: string;
}

export class AnimationDirector {
  /** The pose to draw. */
  readonly pose: Pose;
  readonly heading: Heading = { back: false, hipYaw: 0 };
  /** Smoothed leg yaw, applied procedurally. */
  hipYaw = 0;
  speed = 0;
  stateKey = '';
  /** True while the current layer covers the whole body. */
  fullBody = false;
  /** False while the clip itself moves the legs (dash, jump, fall). */
  feetPlanted = true;

  private readonly target: Pose;
  private readonly scratch: Pose;
  private readonly scratchB: Pose;
  private readonly offset: Pose;
  private readonly upper: Float32Array;
  private readonly hipsBone: number;
  private readonly spineBone: number;
  private readonly mix: GaitMix = { move: 0, run: 0, rate: 0 };
  private phase = 0;
  private fadeMs = 0;
  private fadeElapsed = 0;
  private actionId = '';
  private actionElapsed = 0;
  private actionSeq = 0;
  private deadMs = 0;
  /** Died to a takedown: it falls the other way. */
  private felled = false;
  private shot: { def: ClipDef; key: string; elapsedMs: number; durationMs: number } | null = null;
  /** The last sim action, kept to tell a finished one (follow-up clip) from a cut one. */
  private last: { def: ClipDef; endsAt: number } | null = null;
  private shotSeq = 0;
  private started = false;

  constructor(
    private readonly clips: ClipLibrary,
    private readonly set: CharacterAnimSet,
  ) {
    const bones = clips.rig.names.length;
    this.pose = createPose(bones);
    this.target = createPose(bones);
    this.scratch = createPose(bones);
    this.scratchB = createPose(bones);
    this.offset = createPose(bones);
    this.hipsBone = clips.rig.index('hips');
    this.spineBone = clips.rig.index('spine');
    this.upper = descendantMask(clips.rig.parents, this.spineBone);
  }

  has(key: string): boolean {
    return key in this.set.actions;
  }

  /** Plays a reaction once (hurt, release, shout...). Ignored when the animset has no such entry. */
  play(key: string, durationMs?: number): void {
    const def = this.set.actions[key];
    if (!def) return;
    const natural = ((this.clips.duration(def.clip) * (def.end ?? 1)) / (def.rate ?? 1)) * 1000;
    this.shot = { def, key: `shot:${key}:${++this.shotSeq}`, elapsedMs: 0, durationMs: durationMs ?? natural };
  }

  update(input: BodyAnimInput, dtMs: number): Pose {
    this.speed += (input.speed - this.speed) * (1 - Math.exp(-dtMs / 70));
    this.updateHeading(input, dtMs);
    this.locomotion(input, dtMs, this.target);

    if (this.shot) {
      this.shot.elapsedMs += dtMs;
      if (this.shot.elapsedMs >= this.shot.durationMs) this.shot = null;
    }
    const layer = this.layerFor(input, dtMs);
    const carry = this.set.actions.carry;
    if (carry && input.alive && !layer) {
      this.clips.sample(carry.clip, this.loopTime(carry, this.idleMs), this.scratch);
      this.overlayTorso();
    }
    this.fullBody = layer?.def.layer === 'full';
    this.feetPlanted = input.alive && (!this.fullBody || layer?.def.feet === 'plant');
    this.dazed = input.alive && input.action?.id === 'stagger';
    if (layer) this.applyLayer(layer);

    const stance = input.sneaking ? 'sneak' : 'stand';
    const key = layer ? layer.key : `loco:${stance}`;
    if (key !== this.stateKey) {
      if (this.started) {
        captureOffset(this.offset, this.pose, this.target);
        this.fadeMs = layer ? layer.def.fadeMs : this.stateKey.startsWith('loco') ? 190 : RECOVER_FADE_MS;
        this.fadeElapsed = 0;
      }
      this.stateKey = key;
    }
    this.started = true;
    this.fadeElapsed += dtMs;
    copyPose(this.pose, this.target);
    applyOffset(this.pose, this.offset, decayWeight(this.fadeElapsed, this.fadeMs));
    return this.pose;
  }

  private updateHeading(input: BodyAnimInput, dtMs: number): void {
    const moving = input.alive && input.speed > 0.3;
    legHeading(this.heading, moving ? input.moveAngle : 0);
    const goal = moving && !(input.action && input.attackShape) ? this.heading.hipYaw : 0;
    this.hipYaw += (goal - this.hipYaw) * (1 - Math.exp(-dtMs / 75));
  }

  private applyLayer({ def, time }: Layer): void {
    this.clips.sample(def.clip, time, this.scratch);
    if (def.lift !== undefined) {
      const rest = this.clips.rig.rest.hips[1]!;
      this.scratch.hips[1] = rest + (this.scratch.hips[1]! - rest) * def.lift;
    }
    if (def.layer === 'upper') this.overlayTorso();
    else mixPose(this.target, this.scratch, 1);
  }

  /** Lays the upper body of `scratch` over the target, keeping where its torso points. */
  private overlayTorso(): void {
    mixPose(this.target, this.scratch, 1, this.upper);
    keepTorsoAim(this.target, this.scratch, this.hipsBone, this.spineBone);
  }

  private loopTime(def: ClipDef, ms: number): number {
    return ((ms / 1000) * (def.rate ?? 1)) % this.clips.duration(def.clip);
  }

  private layerFor(input: BodyAnimInput, dtMs: number): Layer | null {
    const actions = this.set.actions;
    const victim = input.action?.id === 'takedown-victim' ? input.action : null;
    const grab = actions['takedown-victim'];
    if (!input.alive && victim && grab && victim.elapsedMs < victim.durations.windup) {
      const t = victim.elapsedMs / Math.max(1, victim.durations.windup);
      const from = grab.start ?? 0;
      return { def: grab, key: 'grabbed', time: (from + t * ((grab.end ?? 1) - from)) * this.clips.duration(grab.clip) };
    }
    if (!input.alive) {
      if (victim) this.felled = true;
      const def = (this.felled ? actions['takedown-death'] : undefined) ?? actions.death;
      if (!def) return null;
      this.deadMs += dtMs;
      const duration = this.clips.duration(def.clip);
      const time = (def.start ?? 0) * duration + (this.deadMs / 1000) * (def.rate ?? 1);
      return { def, time: Math.min(time, duration), key: 'death' };
    }
    this.deadMs = 0;
    this.felled = false;

    const action = input.action;
    if (action) {
      if (action.id !== this.actionId || action.elapsedMs < this.actionElapsed - 1) this.actionSeq++;
      this.actionId = action.id;
      this.actionElapsed = action.elapsedMs;
      const layer = this.actionLayer(action, input, `action:${this.actionSeq}`, dtMs);
      const def = actions[action.id];
      const { windup, active, recover } = action.durations;
      this.last = def?.then ? { def, endsAt: windup + active + recover } : null;
      if (layer) return layer;
    } else {
      // Ran its course (not interrupted by something else): chain the follow-up.
      const { last } = this;
      if (last?.def.then && this.actionElapsed >= last.endsAt - 120) this.play(last.def.then, last.def.thenMs);
      this.last = null;
      this.actionId = '';
    }

    if (this.shot) {
      const { def, key, elapsedMs, durationMs } = this.shot;
      const end = def.end ?? 1;
      return { def, key, time: (elapsedMs / durationMs) * end * this.clips.duration(def.clip) };
    }
    if (input.drawFraction > 0) return this.drawLayer(input.drawFraction, dtMs);
    this.aimMs = 0;
    const up = actions.guardUp;
    if (input.guard && up) return { def: up, key: 'guardUp', time: 0.55 * this.clips.duration(up.clip) };
    return null;
  }

  private aimMs = 0;

  private drawLayer(fraction: number, dtMs: number): Layer | null {
    const { draw, aim } = this.set.actions;
    if (fraction >= 0.999 && aim) {
      this.aimMs += dtMs;
      return { def: aim, key: 'aim', time: this.loopTime(aim, this.aimMs) };
    }
    if (!draw) return null;
    this.aimMs = 0;
    return { def: draw, key: 'draw', time: fraction * this.clips.duration(draw.clip) };
  }

  private actionLayer(action: ActionView, input: BodyAnimInput, key: string, dtMs: number): Layer | null {
    const actions = this.set.actions;
    const { durations, elapsedMs, id } = action;
    const total = durations.windup + durations.active + durations.recover;
    if (id === 'draw') return this.drawLayer(Math.max(0.001, input.drawFraction), dtMs);
    if (id === 'dash') {
      const def = Math.abs(input.moveAngle) > 2.1 ? actions.dashBack : actions.dash;
      if (!def) return null;
      const t = Math.min(1, elapsedMs / Math.max(1, total));
      return { def, key, time: t * (def.end ?? 1) * this.clips.duration(def.clip) };
    }
    // Ranged attacks hold the aim pose through the windup and only then loose.
    if (input.attackShape === 'projectile' && actions.aim && actions.release && !actions[id]?.loop) {
      if (elapsedMs < durations.windup) {
        const def = actions.aim;
        const time = Math.min((elapsedMs / 1000) * (def.rate ?? 1), this.clips.duration(def.clip));
        return { def, key: `${key}:aim`, time };
      }
      const def = actions.release;
      return { def, key: `${key}:loose`, time: ((elapsedMs - durations.windup) / 1000) * (def.rate ?? 1) };
    }
    const def = actions[id] ?? (input.attackShape ? actions[`attack:${input.attackShape}`] : undefined);
    if (!def) return null;
    const duration = this.clips.duration(def.clip);
    if (def.loop) return { def, key, time: this.loopTime(def, elapsedMs) };
    if (input.attackShape) {
      const phases = total > 0 ? durations : { windup: 200, active: 80, recover: 250 };
      return { def, key, time: warpTime(elapsedMs, phases, def) * duration };
    }
    return { def, key, time: Math.min((elapsedMs / 1000) * (def.rate ?? 1), duration * (def.end ?? 1)) };
  }

  private locomotion(input: BodyAnimInput, dtMs: number, out: Pose): void {
    const { actions } = this.set;
    const slow = (input.sneaking ? actions.sneak : undefined) ?? actions.walk;
    const fast = input.sneaking ? undefined : actions.run;
    const idle = (input.sneaking ? actions.crouchIdle : undefined) ?? actions.idle;
    this.idleMs += dtMs;

    if (idle) {
      const time = idle.loop ? this.loopTime(idle, this.idleMs) : (idle.start ?? 0) * this.clips.duration(idle.clip);
      this.clips.sample(idle.clip, time, out);
    } else copyPose(out, this.clips.rig.rest);
    if (!slow) return;

    const slowGait = { duration: this.clips.duration(slow.clip), stride: slow.strideSpeed ?? 1 };
    const fastGait = fast ? { duration: this.clips.duration(fast.clip), stride: fast.strideSpeed ?? 3 } : null;
    mixGait(this.mix, this.speed, slowGait, fastGait);
    // The footwork owns the cycle; a body without feet (a test, a ghost) paces itself.
    if (input.gaitPhase !== undefined) this.phase = input.gaitBack ? 1.5 - input.gaitPhase : input.gaitPhase;
    else this.phase = (this.phase + this.mix.rate * (dtMs / 1000) * (this.heading.back ? -1 : 1) + 1) % 1;
    if (this.mix.move <= 0) return;

    this.clips.sample(slow.clip, this.cycle(slow), this.scratch);
    if (fast && this.mix.run > 0) {
      this.clips.sample(fast.clip, this.cycle(fast), this.scratchB);
      mixPose(this.scratch, this.scratchB, this.mix.run);
    }
    mixPose(out, this.scratch, this.mix.move);
  }

  private cycle(def: ClipDef): number {
    return ((this.phase + (def.phase ?? 0)) % 1) * this.clips.duration(def.clip);
  }

  private idleMs = 0;
  /** Reeling from a stagger: the procedural layer adds the slump and sway. */
  dazed = false;

  /** Blend time used when an interrupted state has no clip of its own. */
  static readonly defaultFadeMs = balance.presentation.blendMs;
}
