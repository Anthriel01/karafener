/** Owner: foundation (movement). */
export interface PlayerBalance {
  maxHp: number;
  radius: number; // m
  runSpeed: number; // m/s
  sneakSpeed: number; // m/s
  /** Distance between two footstep events. */
  strideM: number;
}
