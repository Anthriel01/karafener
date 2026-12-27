/**
 * The watchman's iron-shod staff (DESIGN §12). It keeps the patrol's beat — the butt meets the stone
 * exactly when the sim says `staff:strike` —, hangs frozen in the air the moment he suspects something,
 * crosses the body when he is on guard and reaches up to a dead lamp. Strikes are clips, not this.
 */
import { Vector3, type Object3D } from 'three';
import { ArmIk } from './armIk';

export type StaffStance =
  /** Calm: upright beside him, tapping the beat. */
  | 'beat'
  /** Something is wrong: stopped in mid-air, the iron end hanging out ahead of him. */
  | 'still'
  /** Looking for it: carried low and ready. */
  | 'ready'
  /** Two hands across the body. */
  | 'guard'
  /** Lighting a lamp with its tip. */
  | 'light'
  /** A clip owns the arms. */
  | 'free';

/** Metres of shaft below the grip, in model units: the grip height that rests the butt on the floor. */
export const STAFF_GRIP = 1;
const LIFT = 0.48;
/** The raise starts this long before the beat and the drop this long before it, ms. */
const RAISE_MS = 520;
const DROP_MS = 110;
const BOUNCE_MS = 150;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export class StaffHold {
  /** Height of the butt above the floor, model units (tests read it). */
  butt = 0;
  private readonly right: ArmIk;
  private readonly left: ArmIk;
  private readonly grip = new Vector3(-0.4, STAFF_GRIP, 0.24);
  private readonly dir = new Vector3(0, 1, 0);
  private readonly second = new Vector3();
  private readonly gripGoal = new Vector3();
  private readonly dirGoal = new Vector3();
  private readonly poleRight = new Vector3(-1, -0.5, -0.45);
  private readonly poleLeft = new Vector3(1, -0.6, -0.2);
  private weight = 0;
  private both = 0;
  private sinceBeat = 0;
  private lift = 0;
  private jolt = 0;

  constructor(
    model: Object3D,
    /** Ms between two beats, and into the first one. */
    private period = 2600,
    phase = 0,
  ) {
    this.right = new ArmIk(model, 'r');
    this.left = new ArmIk(model, 'l');
    this.sinceBeat = phase;
  }

  setPeriod(period: number, phase: number): void {
    this.period = period;
    this.sinceBeat = phase;
  }

  /** The sim's beat: the butt is on the stone now. */
  strike(): void {
    this.sinceBeat = 0;
    this.lift = 0;
    this.grip.y = STAFF_GRIP;
    this.dir.set(0, 1, 0.02).normalize();
  }

  /** A blade caught on the shaft. */
  catch(): void {
    this.jolt = 1;
  }

  update(stance: StaffStance, walking: number, phase: number, dtMs: number): void {
    if (dtMs <= 0) return;
    const ease = (tau: number): number => 1 - Math.exp(-dtMs / tau);
    this.weight += ((stance === 'free' ? 0 : 1) - this.weight) * ease(stance === 'free' ? 45 : 90);
    this.both += ((stance === 'guard' || stance === 'light' ? 1 : 0) - this.both) * ease(80);
    this.jolt -= this.jolt * ease(90);

    if (stance === 'beat') this.sinceBeat += dtMs;
    else if (stance !== 'still') this.sinceBeat = 0;
    const left = this.period - this.sinceBeat;

    // How high the staff is off its rest: the anticipation of the next beat.
    let lift = 0;
    if (stance === 'beat') {
      if (left < DROP_MS) lift = Math.pow(Math.max(0, left) / DROP_MS, 0.6);
      else lift = smooth((RAISE_MS - left) / (RAISE_MS - DROP_MS - 120));
      // The clock ran past: the sim is late or he is standing elsewhere; do not hang there.
      if (left < -250) this.sinceBeat = 0;
    } else if (stance === 'still') lift = 1;
    const tau = stance === 'beat' && left < DROP_MS + 40 ? 14 : stance === 'still' ? 70 : 130;
    this.lift += (lift - this.lift) * ease(tau);
    const bounce = stance === 'beat' && this.sinceBeat < BOUNCE_MS ? Math.sin((this.sinceBeat / BOUNCE_MS) * Math.PI) * 0.035 : 0;

    const sway = Math.cos(phase * Math.PI * 4) * 0.035 * walking;
    const goal = this.gripGoal;
    const dir = this.dirGoal;
    if (stance === 'guard') {
      goal.set(-0.34, 0.82 - this.jolt * 0.06, 0.4 - this.jolt * 0.14);
      dir.set(0.82, 0.57, 0);
    } else if (stance === 'light') {
      goal.set(-0.36, 1.04, 0.3);
      dir.set(-0.1, 0.74, 0.66);
    } else if (stance === 'ready') {
      goal.set(-0.42, 0.88 + sway, 0.26);
      dir.set(0.06, 0.86, 0.5);
    } else if (stance === 'still') {
      // Caught mid-swing: a pose of its own, the butt clear of body and floor.
      goal.set(-0.66, 1.42, 0.36);
      dir.set(0.08, 0.8, -0.6);
    } else {
      goal.set(-0.42 - this.lift * 0.04, STAFF_GRIP + LIFT * this.lift + bounce + (1 - this.lift) * (0.03 + sway) * walking, 0.24 + this.lift * 0.14);
      // Raised, it leans out from the body: the gap under the butt is what reads.
      dir.set(-this.lift * 0.06, 1, 0.02 + this.lift * 0.26 + walking * 0.04);
    }
    dir.normalize();
    // The last instant of a beat follows the clock, not a lag: the butt lands on time.
    // And the freeze is sudden: he stops, he does not drift into it.
    const follow = ease(stance === 'beat' && left < DROP_MS + 40 ? 12 : stance === 'still' ? 45 : 75);
    this.grip.lerp(goal, follow);
    this.dir.lerp(dir, follow).normalize();
    this.butt = this.grip.y - STAFF_GRIP * this.dir.y;
  }

  /** Writes the arms; call after the pose and the footwork. */
  apply(): void {
    this.right.solve(this.grip, this.poleRight, this.dir, this.weight);
    if (this.both <= 0.01) return;
    this.second.copy(this.grip).addScaledVector(this.dir, 0.48);
    this.left.solve(this.second, this.poleLeft, null, this.weight * this.both);
  }
}
