/** Owner: engineer D. DOM binding for InputState; the app supplies the screen → ground projection. */
import type { PlayerCommand } from '../sim/contracts/input';
import type { Vec2 } from '../sim/contracts/types';
import { heldButtons, menuPresses, padActive, padState, readPad, type PadPress } from './gamepad';
import { BOUND_CODES, InputState } from './InputState';

export interface InputOptions {
  /** Element that receives mouse buttons. */
  surface: HTMLElement;
  /** Mouse ray onto the ground plane (provided by the renderer). */
  screenToGround(clientX: number, clientY: number): Vec2;
  cameraYawDeg: number;
  onPause(): void;
  /** Window lost focus. */
  onBlur(): void;
  /** Where the hero stands: a gamepad aims from there. */
  playerPos?(): Vec2;
}

export interface InputSource {
  sample(): PlayerCommand;
  /** Off in menus: keys keep their browser behaviour and nothing is recorded (Esc still works). */
  setEnabled(enabled: boolean): void;
  /** Shift toggles sneaking instead of being held (C always toggles). */
  setSneakToggle(toggle: boolean): void;
  /** Forget everything, including the sneak toggle (new run). */
  reset(): void;
  dispose(): void;
  /** Once per frame: new gamepad presses, for menus and pausing. */
  poll?(): PadPress[];
  /** What was touched last. */
  readonly device?: 'keys' | 'pad';
}

export function createInput(options: InputOptions): InputSource {
  const state = new InputState();
  const abort = new AbortController();
  const listen = { signal: abort.signal };
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let enabled = false;
  let device: 'keys' | 'pad' = 'keys';
  let toggles = false;
  let padSneak = false;
  let buttons = new Set<number>();
  let menuHeld = new Set<string>();
  const heading = { x: 0, z: 1 };

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isTrusted) device = 'keys';
      // Never swallow browser shortcuts.
      if (e.ctrlKey || e.metaKey || e.altKey || !BOUND_CODES.has(e.code)) return;
      // A key that just closed a picture or the death moment is spent.
      if (e.defaultPrevented) return;
      if (e.code === 'Escape') {
        if (!e.repeat) options.onPause();
        return;
      }
      if (!enabled) return;
      e.preventDefault();
      // Menus and room changes forget held keys; the repeats of a key still down bring it back.
      if (e.repeat) state.hold(e.code);
      else state.press(e.code);
    },
    listen,
  );
  window.addEventListener('keyup', (e) => state.release(e.code), listen);
  options.surface.addEventListener(
    'mousedown',
    (e) => {
      device = 'keys';
      if (!enabled) return;
      e.preventDefault();
      state.press(`Mouse${e.button}`);
    },
    listen,
  );
  window.addEventListener('mouseup', (e) => state.release(`Mouse${e.button}`), listen);
  window.addEventListener(
    'mousemove',
    (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) device = 'keys';
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    },
    listen,
  );
  window.addEventListener('contextmenu', (e) => e.preventDefault(), listen);
  window.addEventListener(
    'blur',
    () => {
      state.clear();
      options.onBlur();
    },
    listen,
  );

  /** Keys and mouse, with the pad laid over them. */
  function sample(): PlayerCommand {
    const keys = state.sample(options.screenToGround(pointer.x, pointer.y), options.cameraYawDeg);
    const pad = readPad();
    if (!pad || !options.playerPos) return keys;
    const next = padState(pad, buttons, options.playerPos(), heading, options.cameraYawDeg);
    if (toggles && next.sneakDown && !buttons.has(6)) padSneak = !padSneak;
    buttons = heldButtons(pad);
    if (device !== 'pad') return keys;
    return {
      move: next.move,
      aim: next.aim,
      sneak: keys.sneak || (toggles ? padSneak : next.sneakDown),
      attack: keys.attack || next.attack,
      shoot: keys.shoot || next.shoot,
      absorb: keys.absorb || next.absorb,
      cancel: keys.cancel || next.cancel,
      dash: keys.dash || next.dash,
      mend: keys.mend || next.mend,
      interact: keys.interact || next.interact,
    };
  }

  return {
    sample,
    poll() {
      const pad = readPad();
      if (!pad) return [];
      if (padActive(pad)) device = 'pad';
      const { presses, now } = menuPresses(pad, menuHeld);
      menuHeld = now;
      return presses;
    },
    get device() {
      return device;
    },
    setEnabled(value) {
      enabled = value;
      state.clear();
      // A button that chose a menu row is not also a blow in the room.
      const pad = readPad();
      buttons = pad ? heldButtons(pad) : new Set();
    },
    setSneakToggle(toggle) {
      toggles = toggle;
      padSneak = false;
      state.setShiftToggles(toggle);
    },
    reset() {
      padSneak = false;
      state.reset();
    },
    dispose: () => abort.abort(),
  };
}
