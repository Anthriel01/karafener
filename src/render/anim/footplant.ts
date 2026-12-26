/**
 * Procedural footwork: a planted sole stays where it landed in the world, the swinging one flies to
 * where the body will be. Heel and ball act as pivots so a short leg still covers a long stride.
 * The clips keep the arms and torso; they are driven by the same phase.
 */
import { Vector3, type Object3D } from 'three';
import { LegRig } from './legIk';

export interface Ground {
  /** World position of the body; y is the floor. */
  x: number;
  y: number;
  z: number;
  facing: number;
  vx: number;
  vz: number;
  sneaking: boolean;
  /** Turn of the pelvis towards the travel direction, radians. */
  hipYaw: number;
  /** False while a full-body clip owns the legs (dash, jump, death). */
  planted: boolean;
  /** An action holds the stance: no corrective steps. */
  hold: boolean;
}

interface Gait {
  /** Share of a cycle a foot is down. */
  duty: number;
  /** Ground covered while a foot is down, in leg lengths. */
  travel: number;
  /** Hip joint above the ankle, in leg lengths. */
  crouch: number;
  /** Height of the swinging foot, in leg lengths. */
  lift: number;
  /** Sole pitch at landing and at lift-off, going forwards (positive: toes down). */
  land: number;
  push: number;
  /** Half the track width, model units. */
  width: number;
  /** Pelvis rise, model units: positive over the planted foot (walk), negative (run). */
  bob: number;
}

const SNEAK: Gait = { duty: 0.6, travel: 1.82, crouch: 0.68, lift: 0.36, land: 0.22, push: 0.62, width: 0.17, bob: 0.008 };
const WALK: Gait = { duty: 0.6, travel: 1.7, crouch: 0.9, lift: 0.3, land: -0.34, push: 0.72, width: 0.15, bob: 0.014 };
const RUN: Gait = { duty: 0.36, travel: 1.9, crouch: 0.84, lift: 0.56, land: -0.18, push: 0.95, width: 0.13, bob: -0.026 };

/**
 * Sole pivots, model units (the KayKit foot): behind and ahead of the ankle, and the height of the
 * toe joint. Rolling about the joint itself leaves the flat toes exactly where they are.
 */
const HEEL_Z = -0.106;
const BALL_Z = 0.115;
const BALL_Y = 0.026;
/** Below this ground speed the body is standing, m/s. */
const STILL = 0.12;
/** A standing foot this far from its rest spot, or turned this much, takes a step (m, rad). */
const SETTLE_M = 0.085;
const SETTLE_RAD = 0.62;
const SETTLE_MS = 210;
/** Lowest footfall rate while moving, cycles per second. */
const MIN_RATE = 1;
const MAX_DROP = 0.13;

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const frac = (v: number): number => v - Math.floor(v);

interface Foot {
  down: boolean;
  /** Where the ankle sits when the sole lies flat (world). */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Ankle to draw this frame (world). */
  readonly at: Vector3;
  /** Lift-off ankle, pitch and yaw of the step in flight. */
  readonly from: Vector3;
  fromPitch: number;
  fromYaw: number;
  /** Cycle phase at lift-off, or -1 for a step on the clock. */
  lifted: number;
  /** 0..1 of a step on the clock, and how long it takes. */
  t: number;
  ms: number;
  lift: number;
  /** Spot a clocked step lands on, relative to the body: right and ahead, metres. */
  side: number;
  ahead: number;
}

const createFoot = (): Foot => ({
  down: true,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  at: new Vector3(),
  from: new Vector3(),
  fromPitch: 0,
  fromYaw: 0,
  lifted: -1,
  t: 0,
  ms: SETTLE_MS,
  lift: 0,
  side: 0,
  ahead: 0,
});

export class Stride {
  /** Cycle position shared with the arm-swing clips; the left foot lands at 0. */
  phase = 0;
  /** True while the body travels backwards relative to its feet. */
  back = false;
  /** 0 standing, 1 fully in the gait. */
  moving = 0;
  private readonly rig: LegRig;
  private readonly feet: [Foot, Foot] = [createFoot(), createFoot()];
  private readonly ankle = new Vector3();
  private readonly joint = new Vector3();
  private readonly target = [new Vector3(), new Vector3()];
  private readonly gait: Gait = { ...WALK };
  private run = 0;
  private crouch = 0;
  private weight = 0;
  private drop = 0;
  private dip = 0;
  private dipSpeed = 0;
  private lastSpeed = 0;
  private wasMoving = false;
  private lastX = 0;
  private lastZ = 0;
  private placed = false;

  constructor(
    model: Object3D,
    /** Model units to metres. */
    private readonly scale: number,
  ) {
    this.rig = new LegRig(model);
  }

  /** World position and state of a sole, for tests and dust. */
  footDown(side: number): boolean {
    return this.feet[side]!.down;
  }

  /** Steps one foot ahead of the body: the weight behind a strike. */
  lunge(side: number, metres: number, ms: number, g: Ground): void {
    const foot = this.feet[side]!;
    if (!foot.down) return;
    this.startStep(foot, (side === 0 ? 1 : -1) * this.gait.width * this.scale, metres, ms, this.rig.length * this.scale * 0.22, g);
  }

  /** Moves the feet along by one frame. A zero time step (hitstop) holds them. */
  advance(g: Ground, dtMs: number): void {
    const speed = Math.hypot(g.vx, g.vz);
    if (!this.placed || Math.hypot(g.x - this.lastX, g.z - this.lastZ) > 1.2) this.reset(g);
    this.lastX = g.x;
    this.lastZ = g.z;
    if (dtMs <= 0) return;
    const dt = dtMs / 1000;
    const length = this.rig.length * this.scale;
    const moving = speed > STILL && g.planted;

    // Starts and stops press the body into its knees.
    const push = Math.min(3, Math.abs(speed - this.lastSpeed));
    this.lastSpeed = speed;
    this.dipSpeed += push * 0.11;
    this.dipSpeed -= (this.dip * 260 + this.dipSpeed * 22) * dt;
    this.dip = Math.max(-0.02, Math.min(0.06, this.dip + this.dipSpeed * dt));

    const k = 1 - Math.exp(-dtMs / 110);
    this.run += ((g.sneaking ? 0 : smooth(length * 7, length * 11, speed)) - this.run) * k;
    this.crouch += ((g.sneaking ? 1 : 0) - this.crouch) * k;
    this.moving += (smooth(STILL, 0.7, speed) - this.moving) * (1 - Math.exp(-dtMs / 90));
    this.blendGait();
    const gait = this.gait;

    const travelYaw = speed > STILL ? Math.atan2(g.vx, g.vz) : g.facing;
    const legYaw = wrap(g.facing + g.hipYaw);
    this.back = speed > STILL && Math.abs(wrap(travelYaw - legYaw)) > 1.75;
    const cycle = Math.min((gait.travel * length) / gait.duty, Math.max(speed, 0.25) / MIN_RATE);

    if (moving) {
      if (!this.wasMoving) this.kickOff(g);
      this.phase = frac(this.phase + (speed * dt) / cycle);
    }
    this.wasMoving = moving;

    for (let side = 0; side < 2; side++) {
      const foot = this.feet[side]!;
      const other = this.feet[1 - side]!;
      if (!foot.down && foot.lifted < 0) {
        this.clockStep(foot, g, dtMs, moving ? legYaw : g.facing);
        continue;
      }
      const p = frac(this.phase + side * 0.5);
      if (!moving) {
        if (!foot.down) {
          // The body stopped mid-stride: finish the step on the clock, onto the rest spot.
          this.startStep(foot, this.restSide(side), this.restAhead(side), 140, gait.lift * length * 0.5, g);
        }
        this.settlePitch(foot, dtMs);
        continue;
      }
      if (foot.down) {
        const gap = Math.hypot(foot.x - g.x, foot.z - g.z);
        const stretched = gap > gait.travel * length * 0.85 && other.down;
        const twisted = Math.abs(wrap(foot.yaw - legYaw)) > 1.35 && other.down;
        if (p >= gait.duty || stretched || twisted) this.liftOff(foot, p);
        else this.roll(foot, p / gait.duty, travelYaw, dtMs);
      }
      if (!foot.down) this.swing(foot, side, p, cycle / speed, travelYaw, legYaw, g);
    }

    if (!moving && g.planted && !g.hold && this.feet[0].down && this.feet[1].down) this.settle(g);
  }

  /** Writes the legs. `clipDip` is the hips height of the clip pose already on the bones. */
  apply(hips: Object3D, g: Ground, dtMs: number): void {
    const goal = g.planted ? 1 : 0;
    this.weight += (goal - this.weight) * (1 - Math.exp(-Math.max(0, dtMs) / 55));
    if (this.weight < 0.02) {
      // The clip owns the legs: keep the plants under its feet so the hand-back does not jump.
      this.capture(g);
      return;
    }
    const s = this.scale;
    const rig = this.rig;
    const sin = Math.sin(g.facing);
    const cos = Math.cos(g.facing);
    for (let side = 0; side < 2; side++) {
      const at = this.feet[side]!.at;
      const dx = at.x - g.x;
      const dz = at.z - g.z;
      this.target[side]!.set((dx * cos - dz * sin) / s, (at.y - g.y) / s, (dx * sin + dz * cos) / s);
    }

    // Pelvis: the gait carries its own height; standing keeps the clip's.
    const length = rig.length;
    const bob = this.gait.bob * Math.cos(this.phase * Math.PI * 4 - this.gait.duty * Math.PI * 2);
    const carried = rig.ankleHeight + this.gait.crouch * length - rig.jointLift + bob;
    const mix = this.moving * this.weight;
    hips.position.y += (carried - hips.position.y) * mix - (this.dip / s) * this.weight;

    // Lower it further if a planted foot would be out of reach.
    rig.readHips();
    let need = 0;
    const max = length * 0.992;
    for (let side = 0; side < 2; side++) {
      rig.hipJoint(side, this.joint);
      const t = this.target[side]!;
      const flat = Math.min(max * 0.96, Math.hypot(t.x - this.joint.x, t.z - this.joint.z));
      need = Math.max(need, this.joint.y - (t.y + Math.sqrt(max * max - flat * flat)));
    }
    this.drop = Math.max(Math.min(MAX_DROP, need), this.drop * Math.exp(-dtMs / 90));
    hips.position.y -= this.drop * this.weight;
    rig.readHips();

    for (let side = 0; side < 2; side++) {
      const foot = this.feet[side]!;
      rig.solve(side, this.target[side]!, wrap(foot.yaw - g.facing), foot.pitch, this.weight);
    }
  }

  private reset(g: Ground): void {
    this.placed = true;
    this.wasMoving = false;
    this.drop = this.dip = this.dipSpeed = 0;
    this.lastSpeed = Math.hypot(g.vx, g.vz);
    this.lastX = g.x;
    this.lastZ = g.z;
    this.crouch = g.sneaking ? 1 : 0;
    this.blendGait();
    this.weight = g.planted ? 1 : 0;
    for (let side = 0; side < 2; side++) this.plant(this.feet[side]!, this.spot(g, g.facing, this.restSide(side), this.restAhead(side)), g.y, g.facing);
  }

  private blendGait(): void {
    const out = this.gait;
    for (const key of Object.keys(WALK) as (keyof Gait)[]) {
      const walk = WALK[key] + (RUN[key] - WALK[key]) * this.run;
      out[key] = walk + (SNEAK[key] - walk) * this.crouch;
    }
  }

  private restSide(side: number): number {
    return (side === 0 ? 1 : -1) * (0.19 + this.crouch * 0.015) * this.scale;
  }

  /** A crouched body stands staggered, ready to move. */
  private restAhead(side: number): number {
    return (side === 0 ? 1 : -1) * this.crouch * 0.11 * this.scale - 0.02 * this.scale;
  }

  private readonly point = { x: 0, z: 0 };

  /** World point `right`/`ahead` of the body for a heading (the model's left is +x). */
  private spot(g: Ground, yaw: number, side: number, ahead: number): { x: number; z: number } {
    this.point.x = g.x + Math.cos(yaw) * side + Math.sin(yaw) * ahead;
    this.point.z = g.z - Math.sin(yaw) * side + Math.cos(yaw) * ahead;
    return this.point;
  }

  private plant(foot: Foot, at: { x: number; z: number }, y: number, yaw: number): void {
    foot.down = true;
    foot.x = at.x;
    foot.y = y;
    foot.z = at.z;
    foot.yaw = yaw;
    foot.pitch = 0;
    foot.lifted = -1;
    this.pose(foot);
  }

  /** The ankle of a planted sole: rolled about the heel or the ball by its pitch. */
  private pose(foot: Foot): void {
    const s = this.scale;
    const ball = foot.pitch > 0;
    const pivot = (ball ? BALL_Z : HEEL_Z) * s;
    const base = ball ? BALL_Y * s : 0;
    const up = this.rig.ankleHeight * s - base;
    const cos = Math.cos(foot.pitch);
    const sin = Math.sin(foot.pitch);
    const y = base + up * cos + pivot * sin;
    const ahead = pivot - pivot * cos + up * sin;
    foot.at.set(foot.x + Math.sin(foot.yaw) * ahead, foot.y + y, foot.z + Math.cos(foot.yaw) * ahead);
  }

  /** First stride from standing: the foot left behind goes first. */
  private kickOff(g: Ground): void {
    const along = (f: Foot): number => (f.x - g.x) * g.vx + (f.z - g.z) * g.vz;
    const rear = along(this.feet[0]) < along(this.feet[1]) ? 0 : 1;
    // Front foot partly through its stance, rear foot half a cycle later (already due to lift).
    this.phase = frac(this.gait.duty * 0.45 - (1 - rear) * 0.5);
  }

  private liftOff(foot: Foot, p: number): void {
    this.pose(foot);
    foot.down = false;
    foot.from.copy(foot.at);
    foot.fromPitch = foot.pitch;
    foot.fromYaw = foot.yaw;
    foot.lifted = p;
  }

  /** Heel strike, flat, toe off: `u` is the share of the stance gone by. */
  private roll(foot: Foot, u: number, travelYaw: number, dtMs: number): void {
    const along = Math.cos(wrap(travelYaw - foot.yaw));
    const forward = Math.max(0, along);
    const backward = Math.max(0, -along);
    const land = this.gait.land * forward + 0.3 * backward;
    const push = this.gait.push * forward - 0.16 * backward;
    const goal = land * (1 - smooth(0, 0.28, u)) + push * smooth(0.48, 1, u);
    foot.pitch += (goal - foot.pitch) * (1 - Math.exp(-dtMs / 25));
    this.pose(foot);
  }

  private swing(foot: Foot, side: number, p: number, period: number, travelYaw: number, legYaw: number, g: Ground): void {
    // Wrapped past the end of the cycle: the foot lands where it was heading.
    const landing = p < foot.lifted - 1e-6;
    const s = landing ? 1 : Math.min(1, (p - foot.lifted) / Math.max(0.05, 1 - foot.lifted));
    const gait = this.gait;
    const left = landing ? 0 : (1 - p) * period;
    // Slightly ahead of centre: the toe-off roll buys reach behind that the heel strike lacks in front.
    const half = (gait.duty * Math.hypot(g.vx, g.vz) * period) / 2 + this.rig.length * this.scale * 0.08;
    const at = this.spot(g, legYaw, (side === 0 ? 1 : -1) * gait.width * this.scale, 0);
    const x = at.x + g.vx * left + Math.sin(travelYaw) * half;
    const z = at.z + g.vz * left + Math.cos(travelYaw) * half;
    const along = Math.cos(wrap(travelYaw - legYaw));
    const land = gait.land * Math.max(0, along) + 0.3 * Math.max(0, -along);

    if (landing) {
      foot.down = true;
      foot.x = x;
      foot.z = z;
      foot.y = g.y;
      foot.yaw = legYaw;
      foot.pitch = land;
      foot.lifted = -1;
      this.pose(foot);
      return;
    }
    // The landing pose of the ankle, then blend towards it from the lift-off.
    foot.x = x;
    foot.z = z;
    foot.y = g.y;
    foot.yaw = legYaw;
    foot.pitch = land;
    this.pose(foot);
    // Up before it travels, over the spot before it touches: neither end scrapes.
    const ease = smooth(0.05, 0.93, s);
    const rise = Math.pow(Math.sin(Math.PI * s), 0.7) * gait.lift * this.rig.length * this.scale;
    foot.at.x = foot.from.x + (foot.at.x - foot.from.x) * ease;
    foot.at.z = foot.from.z + (foot.at.z - foot.from.z) * ease;
    foot.at.y = foot.from.y + (foot.at.y - foot.from.y) * ease + rise;
    foot.pitch = foot.fromPitch + (land - foot.fromPitch) * smooth(0, 0.85, s);
    foot.yaw = foot.fromYaw + wrap(legYaw - foot.fromYaw) * ease;
  }

  private settlePitch(foot: Foot, dtMs: number): void {
    if (!foot.down) return;
    foot.pitch -= foot.pitch * (1 - Math.exp(-dtMs / 70));
    this.pose(foot);
  }

  /** Standing: the worse-placed foot takes a step (turning on the spot, ending a stride). */
  private settle(g: Ground): void {
    let worst = -1;
    let error = 1;
    for (let side = 0; side < 2; side++) {
      const foot = this.feet[side]!;
      const at = this.spot(g, g.facing, this.restSide(side), this.restAhead(side));
      const off = Math.max(Math.hypot(foot.x - at.x, foot.z - at.z) / SETTLE_M, Math.abs(wrap(foot.yaw - g.facing)) / SETTLE_RAD);
      if (off > error) {
        error = off;
        worst = side;
      }
    }
    if (worst < 0) return;
    this.startStep(this.feet[worst]!, this.restSide(worst), this.restAhead(worst), SETTLE_MS, this.rig.length * this.scale * 0.2, g);
  }

  private startStep(foot: Foot, side: number, ahead: number, ms: number, lift: number, g: Ground): void {
    if (foot.down) this.pose(foot);
    foot.down = false;
    foot.from.copy(foot.at);
    foot.fromPitch = foot.pitch;
    foot.fromYaw = foot.yaw;
    foot.lifted = -1;
    foot.t = 0;
    foot.ms = ms;
    foot.lift = lift;
    foot.side = side;
    foot.ahead = ahead;
    foot.y = g.y;
  }

  private clockStep(foot: Foot, g: Ground, dtMs: number, yaw: number): void {
    foot.t = Math.min(1, foot.t + dtMs / foot.ms);
    const at = this.spot(g, yaw, foot.side, foot.ahead);
    if (foot.t >= 1) {
      this.plant(foot, at, g.y, yaw);
      return;
    }
    foot.x = at.x;
    foot.z = at.z;
    foot.y = g.y;
    foot.yaw = yaw;
    foot.pitch = 0;
    this.pose(foot);
    const ease = smooth(0, 1, foot.t);
    foot.at.x = foot.from.x + (foot.at.x - foot.from.x) * ease;
    foot.at.z = foot.from.z + (foot.at.z - foot.from.z) * ease;
    foot.at.y = foot.from.y + (foot.at.y - foot.from.y) * ease + Math.sin(Math.PI * foot.t) * foot.lift;
    foot.pitch = foot.fromPitch * (1 - ease) + Math.sin(Math.PI * foot.t) * 0.3;
    foot.yaw = foot.fromYaw + wrap(yaw - foot.fromYaw) * ease;
  }

  private capture(g: Ground): void {
    const s = this.scale;
    const sin = Math.sin(g.facing);
    const cos = Math.cos(g.facing);
    this.rig.readHips();
    for (let side = 0; side < 2; side++) {
      this.rig.ankle(side, this.ankle);
      this.point.x = g.x + s * (this.ankle.x * cos + this.ankle.z * sin);
      this.point.z = g.z + s * (-this.ankle.x * sin + this.ankle.z * cos);
      this.plant(this.feet[side]!, this.point, g.y, g.facing);
    }
  }
}
