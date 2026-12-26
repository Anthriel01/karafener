/**
 * Gamepad → the same commands as keys and mouse (V1-V3 §2): left stick walks, right stick aims,
 * X dagger, RT bow, LB swallow, A shadow step, LT sneak, Y held sear, RB use, B let go, Start pause.
 * The mapping is pure; only `createPadReader` touches the browser.
 */
import type { Vec2 } from '../sim/contracts/types';
import { DEG2RAD } from '../core/angle';

export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;

const DEAD = 0.22;
const TRIGGER = 0.35;
/** How far the right stick reaches when pushed all the way, m. */
export const AIM_REACH_M = 7;
/** Aim kept in front of the hero while only walking, m. */
const AIM_AHEAD_M = 3;

export interface PadSnapshot {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** A stick with its dead zone removed: length 0..1. */
export function stick(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  if (length < DEAD) return { x: 0, y: 0 };
  const scaled = Math.min(1, (length - DEAD) / (1 - DEAD));
  return { x: (x / length) * scaled, y: (y / length) * scaled };
}

/** Screen right and down → world, for a camera turned `yawDeg`; the length is kept. */
export function stickToWorld(right: number, down: number, yawDeg: number): Vec2 {
  const yaw = yawDeg * DEG2RAD;
  return { x: right * Math.cos(yaw) + down * Math.sin(yaw), z: -right * Math.sin(yaw) + down * Math.cos(yaw) };
}

export const held = (pad: PadSnapshot, button: number): boolean => {
  const b = pad.buttons[button];
  return b !== undefined && (b.pressed || b.value > TRIGGER);
};

export interface PadState {
  move: Vec2;
  aim: Vec2;
  sneakDown: boolean;
  attack: boolean;
  shoot: boolean;
  absorb: boolean;
  cancel: boolean;
  dash: boolean;
  mend: boolean;
  interact: boolean;
}

/**
 * `before` are the buttons of the previous sample, so a press counts once. `heading` is where the
 * hero last walked: the aim while the right stick rests.
 */
export function padState(
  pad: PadSnapshot,
  before: ReadonlySet<number>,
  player: Readonly<Vec2>,
  heading: Vec2,
  yawDeg: number,
): PadState {
  const left = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  const right = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
  const move = stickToWorld(left.x, left.y, yawDeg);
  const pointed = stickToWorld(right.x, right.y, yawDeg);
  const walking = Math.hypot(move.x, move.z);
  if (walking > 0) {
    heading.x = move.x / walking;
    heading.z = move.z / walking;
  }
  const aiming = right.x !== 0 || right.y !== 0;
  const reach = aiming ? AIM_REACH_M : AIM_AHEAD_M;
  const towards = aiming ? pointed : heading;
  const pressed = (button: number) => held(pad, button) && !before.has(button);
  return {
    move,
    aim: { x: player.x + towards.x * reach, z: player.z + towards.z * reach },
    sneakDown: held(pad, PAD.lt),
    attack: pressed(PAD.x),
    shoot: held(pad, PAD.rt),
    absorb: held(pad, PAD.lb),
    cancel: pressed(PAD.b),
    dash: pressed(PAD.a),
    mend: held(pad, PAD.y),
    interact: pressed(PAD.rb),
  };
}

/** Anything moved or pressed: the player is holding the pad. */
export const padActive = (pad: PadSnapshot): boolean =>
  pad.buttons.some((b) => b.pressed || b.value > TRIGGER) || pad.axes.some((a) => Math.abs(a) > 0.5);

/** A button press as the menus hear it. */
export type PadPress = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'start';

const MENU: readonly (readonly [number, PadPress])[] = [
  [PAD.up, 'up'],
  [PAD.down, 'down'],
  [PAD.left, 'left'],
  [PAD.right, 'right'],
  [PAD.a, 'confirm'],
  [PAD.b, 'back'],
  [PAD.start, 'start'],
  [PAD.x, 'confirm'],
  [PAD.y, 'confirm'],
];

/** New presses since `before`, the left stick counting as the arrows. */
export function menuPresses(pad: PadSnapshot, before: ReadonlySet<string>): { presses: PadPress[]; now: Set<string> } {
  const now = new Set<string>();
  const presses: PadPress[] = [];
  const note = (key: string, press: PadPress) => {
    now.add(key);
    if (!before.has(key)) presses.push(press);
  };
  for (const [button, press] of MENU) if (held(pad, button)) note(`b${button}`, press);
  const { x, y } = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  if (Math.abs(y) > 0.6) note(`y${Math.sign(y)}`, y < 0 ? 'up' : 'down');
  if (Math.abs(x) > 0.6) note(`x${Math.sign(x)}`, x < 0 ? 'left' : 'right');
  return { presses, now };
}

export const heldButtons = (pad: PadSnapshot): Set<number> =>
  new Set(pad.buttons.flatMap((_, i) => (held(pad, i) ? [i] : [])));

/** The first connected standard pad, or `null` where there is none (or no API). */
export function readPad(): PadSnapshot | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  for (const pad of navigator.getGamepads()) if (pad?.connected && pad.mapping === 'standard') return pad;
  return null;
}
