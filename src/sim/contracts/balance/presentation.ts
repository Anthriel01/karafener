/** Owner: engineer C (render, animation). Camera yaw is also used by input for screen-relative movement. */
export interface PresentationBalance {
  cameraYawDeg: number;
  cameraPitchDeg: number;
  /** Visible world height of the orthographic view, m. */
  cameraViewHeight: number;
  blendMs: number;
  attackBlendMs: number;
  blockerHeightM: { low: number; high: number };
}
