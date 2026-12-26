import { describe, expect, it } from 'vitest';
import { InputState, MOUSE_LEFT, MOUSE_RIGHT } from '../src/input/InputState';
import { screenToWorldMove } from '../src/input/mapping';

describe('input', () => {
  it('rotates screen directions by the camera yaw', () => {
    const up = screenToWorldMove(0, 1, 45);
    expect(up.x).toBeCloseTo(-Math.SQRT1_2);
    expect(up.z).toBeCloseTo(-Math.SQRT1_2);
    const right = screenToWorldMove(1, 0, 45);
    expect(right.x).toBeCloseTo(Math.SQRT1_2);
    expect(right.z).toBeCloseTo(-Math.SQRT1_2);
    expect(Math.hypot(...Object.values(screenToWorldMove(1, 1, 45)))).toBeCloseTo(1);
  });

  it('separates edge and held keys and toggles sneak with C', () => {
    const input = new InputState();
    const sample = () => input.sample({ x: 0, z: 0 }, 45);
    input.press(MOUSE_LEFT);
    input.press(MOUSE_RIGHT);
    expect(sample()).toMatchObject({ attack: true, shoot: true });
    expect(sample()).toMatchObject({ attack: false, shoot: true });
    input.release(MOUSE_RIGHT);
    expect(sample().shoot).toBe(false);
    input.press('KeyC');
    input.release('KeyC');
    expect(sample().sneak).toBe(true);
    expect(sample().sneak).toBe(true);
    input.press('KeyC');
    expect(sample().sneak).toBe(false);
  });

  it('keeps a tap that happens between two samples, and forgets on focus loss', () => {
    const input = new InputState();
    input.press('KeyQ');
    input.release('KeyQ');
    expect(input.sample({ x: 0, z: 0 }, 45).absorb).toBe(true);
    expect(input.sample({ x: 0, z: 0 }, 45).absorb).toBe(false);
    input.press('KeyW');
    input.press('ShiftLeft');
    input.clear();
    expect(input.sample({ x: 0, z: 0 }, 45)).toMatchObject({ move: { x: 0, z: 0 }, sneak: false });
  });

  it('ignores Ctrl', () => {
    const input = new InputState();
    input.press('ControlLeft');
    expect(input.sample({ x: 0, z: 0 }, 45).sneak).toBe(false);
  });

  it('lets Shift toggle when the setting asks for it', () => {
    const input = new InputState();
    const sneak = () => input.sample({ x: 0, z: 0 }, 45).sneak;
    input.setShiftToggles(true);
    input.press('ShiftLeft');
    input.release('ShiftLeft');
    expect(sneak()).toBe(true);
    input.press('ShiftLeft');
    input.release('ShiftLeft');
    expect(sneak()).toBe(false);
    input.press('ShiftRight');
    input.setShiftToggles(false);
    expect(sneak()).toBe(true);
    input.release('ShiftRight');
    expect(sneak()).toBe(false);
  });
});
