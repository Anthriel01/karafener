/** Per-body visual state: smoothed facing, lean, head look, recoil, and the director's input. */
import { angleDiff, wrapAngle } from '../../core/angle';
import type { ActionView, BodyView } from '../../sim/contracts/view';
import { TICK_MS } from '../../sim/contracts/types';
import type { BodyAnimInput } from '../anim/director';
import type { AttackShape } from '../../sim/contracts/content';
import type { CharacterView } from './CharacterView';

export const approach = (current: number, goal: number, dtMs: number, tauMs: number): number =>
  current + (goal - current) * (1 - Math.exp(-dtMs / tauMs));

const STRIKE_LEAD_MS = 90;

/** 0 at rest, 1 fully wound, -0.7 driven through the strike. */
function coilAt({ elapsedMs: t, durations: { windup, active, recover } }: ActionView): number {
  const release = windup - Math.min(STRIKE_LEAD_MS, windup * 0.4);
  if (t < release) {
    const k = Math.min(1, t / Math.max(1, release * 0.75));
    return k * (2 - k);
  }
  if (t < windup + active) return 1 - 1.7 * Math.min(1, (t - release) / Math.max(1, windup - release));
  return -0.7 * Math.max(0, 1 - (t - windup - active) / Math.max(1, recover * 0.7));
}

export class BodyMotion {
  facing = 0;
  lookYaw = 0;
  flinch = 0;
  flash = 0;
  /** How much anticipation this body adds on top of its attack clips (guards telegraph, the hero is snappy). */
  coilScale = 1;
  private coil = 0;
  private dive = 0;
  private leanPitch = 0;
  private leanRoll = 0;
  private time = 0;
  private prevX = 0;
  private prevZ = 0;
  private placed = false;
  private readonly action = { id: '', phase: 'windup' as const, elapsedMs: 0, durations: { windup: 0, active: 0, recover: 0 } };
  readonly input: BodyAnimInput = {
    alive: true,
    action: null,
    attackShape: null,
    speed: 0,
    moveAngle: 0,
    sneaking: false,
    drawFraction: 0,
    guard: false,
  };

  /**
   * Reads the sim body and drives the view. `alpha` interpolates the last tick; `lookAt` is a world
   * facing the head should turn to (null: straight ahead).
   */
  step(
    view: CharacterView,
    body: BodyView,
    shape: AttackShape['kind'] | null,
    alpha: number,
    frameMs: number,
    turnTauMs: number,
    lookAt: number | null,
  ): void {
    const dt = body.hitstopMs > 0 ? 0 : frameMs;
    this.time += dt / 1000;
    if (!this.placed) {
      this.facing = body.facing;
      this.placed = true;
    }
    const input = this.input;
    input.alive = body.alive;
    input.sneaking = body.sneaking;
    input.attackShape = body.action ? shape : null;
    if (body.action) {
      // Positions are drawn one tick behind, so the action clock is too.
      const lag = body.hitstopMs > 0 ? 0 : (1 - alpha) * TICK_MS;
      this.action.id = body.action.id;
      this.action.elapsedMs = Math.max(0, body.action.elapsedMs - lag);
      Object.assign(this.action.durations, body.action.durations);
      input.action = this.action;
    } else input.action = null;

    // A takedown victim is already dead but is still being turned into the blade.
    if (body.alive || body.action?.id === 'takedown-victim') this.facing = wrapAngle(this.facing + angleDiff(this.facing, body.facing) * (1 - Math.exp(-dt / turnTauMs)));
    const vx = body.velocity.x;
    const vz = body.velocity.z;
    if (dt > 0) {
      input.speed = Math.hypot(vx, vz);
      input.moveAngle = input.speed > 0.05 ? angleDiff(this.facing, Math.atan2(vx, vz)) : 0;
      this.lean(vx, vz, dt, view.director.fullBody || !body.alive);
    }

    const yaw = lookAt === null || !body.alive ? 0 : Math.max(-1.15, Math.min(1.15, angleDiff(this.facing, lookAt)));
    this.lookYaw = approach(this.lookYaw, yaw, dt, 130);
    this.flinch = approach(this.flinch, 0, dt, 120);
    this.flash = approach(this.flash, 0, frameMs, 85);

    const add = view.additive;
    add.lookYaw = this.lookYaw;
    add.flinch = this.flinch;
    // A shadow step throws the whole body into the travel direction.
    this.dive = approach(this.dive, body.alive && input.action?.id === 'dash' ? 1 : 0, dt, 35);
    const along = Math.cos(input.moveAngle);
    add.leanPitch = this.leanPitch + this.dive * 0.38 * along;
    add.leanRoll = this.leanRoll - this.dive * 0.25 * Math.sin(input.moveAngle);
    add.time = this.time;
    const still = body.alive && !body.action && input.speed < 0.2;
    add.breathe = approach(add.breathe, still ? (body.sneaking ? 1 : 0.3) : 0, dt, 200);
    const coil = input.attackShape && input.attackShape !== 'projectile' && body.alive ? coilAt(this.action) : 0;
    this.coil = approach(this.coil, coil * this.coilScale, dt, 28);
    add.coil = this.coil;
    add.stoop = view.spec.stoop ?? 0;
    add.slump = approach(add.slump, view.director.dazed ? 1 : 0, dt, 90);
    view.materials.flash.value = this.flash;
    view.animate(input, dt);
  }

  private lean(vx: number, vz: number, dtMs: number, suppressed: boolean): void {
    const dt = dtMs / 1000;
    const ax = (vx - this.prevX) / dt;
    const az = (vz - this.prevZ) / dt;
    this.prevX = vx;
    this.prevZ = vz;
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    const forward = ax * sin + az * cos;
    const side = ax * cos - az * sin;
    const speedForward = vx * sin + vz * cos;
    const pitch = suppressed ? 0 : Math.max(-0.14, Math.min(0.2, forward * 0.008 + speedForward * 0.02));
    const roll = suppressed ? 0 : Math.max(-0.13, Math.min(0.13, -side * 0.006));
    this.leanPitch = approach(this.leanPitch, pitch, dtMs, 120);
    this.leanRoll = approach(this.leanRoll, roll, dtMs, 120);
  }
}
