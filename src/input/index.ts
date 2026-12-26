/** Owner: engineer D. DOM binding for InputState; the app supplies the screen → ground projection. */
import type { PlayerCommand } from '../sim/contracts/input';
import type { Vec2 } from '../sim/contracts/types';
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
}

export function createInput(options: InputOptions): InputSource {
  const state = new InputState();
  const abort = new AbortController();
  const listen = { signal: abort.signal };
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let enabled = false;

  window.addEventListener(
    'keydown',
    (e) => {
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

  return {
    sample: () => state.sample(options.screenToGround(pointer.x, pointer.y), options.cameraYawDeg),
    setEnabled(value) {
      enabled = value;
      state.clear();
    },
    setSneakToggle: (toggle) => state.setShiftToggles(toggle),
    reset: () => state.reset(),
    dispose: () => abort.abort(),
  };
}
