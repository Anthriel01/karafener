/** Owner: engineer C. */
import type { PresentationBalance } from '../../sim/contracts/balance';

export const presentation: PresentationBalance = {
  cameraYawDeg: 45,
  cameraPitchDeg: 35,
  cameraViewHeight: 15,
  blendMs: 120,
  attackBlendMs: 60,
  blockerHeightM: { low: 1.0, high: 2.6 },
};
