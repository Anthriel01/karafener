/**
 * Pure key/button state → PlayerCommand (DESIGN §2). No DOM here, so it is unit-testable.
 * A press and release between two samples still registers for one sample.
 */
import type { PlayerCommand } from '../sim/contracts/input';
import type { Vec2 } from '../sim/contracts/types';
import { screenToWorldMove } from './mapping';

export const MOUSE_LEFT = 'Mouse0';
export const MOUSE_RIGHT = 'Mouse2';

/** `KeyboardEvent.code` values (layout independent) plus the two mouse buttons. No Ctrl on purpose. */
export const BOUND_CODES: ReadonlySet<string> = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyQ', 'KeyR', 'KeyE', 'KeyX',
  'Space', 'Escape', MOUSE_LEFT, MOUSE_RIGHT,
]);

/** Keys that mean something for as long as they are down. */
const HELD_CODES: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

export class InputState {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private sneakToggle = false;
  private shiftToggles = false;
  private pauseRequested = false;

  /** Setting "toggle sneak": Shift then behaves like C instead of being held. */
  setShiftToggles(toggles: boolean): void {
    this.shiftToggles = toggles;
    if (!toggles) this.sneakToggle = false;
  }

  press(code: string): void {
    if (!BOUND_CODES.has(code) || this.down.has(code)) return;
    this.down.add(code);
    this.pressed.add(code);
    if (code === 'KeyC' || (this.shiftToggles && code.startsWith('Shift'))) this.sneakToggle = !this.sneakToggle;
    if (code === 'Escape') this.pauseRequested = true;
  }

  /** A repeat of a key that is still down: held again, but not pressed again. */
  hold(code: string): void {
    if (HELD_CODES.has(code)) this.down.add(code);
  }

  release(code: string): void {
    this.down.delete(code);
  }

  /** Focus loss: forget held keys and pending presses (the sneak toggle is a setting and stays). */
  clear(): void {
    this.down.clear();
    this.pressed.clear();
    this.pauseRequested = false;
  }

  reset(): void {
    this.clear();
    this.sneakToggle = false;
  }

  consumePause(): boolean {
    const requested = this.pauseRequested;
    this.pauseRequested = false;
    return requested;
  }

  /** Call once per simulation tick: edge presses are consumed. */
  sample(aim: Vec2, cameraYawDeg: number): PlayerCommand {
    const held = (code: string) => this.down.has(code) || this.pressed.has(code);
    const edge = (code: string) => this.pressed.has(code);
    const axis = (positive: string, negative: string) => Number(held(positive)) - Number(held(negative));
    const cmd: PlayerCommand = {
      move: screenToWorldMove(axis('KeyD', 'KeyA'), axis('KeyW', 'KeyS'), cameraYawDeg),
      aim: { x: aim.x, z: aim.z },
      sneak: this.sneakToggle || (!this.shiftToggles && (held('ShiftLeft') || held('ShiftRight'))),
      attack: edge(MOUSE_LEFT),
      shoot: held(MOUSE_RIGHT),
      absorb: held('KeyQ'),
      cancel: edge('KeyX'),
      dash: edge('Space'),
      mend: held('KeyR'),
      interact: edge('KeyE'),
    };
    this.pressed.clear();
    return cmd;
  }
}
