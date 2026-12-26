/** Owner: engineer C. Clip names are placeholders until they are checked against the real GLB. */
import type { AnimSetDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { blendMs, attackBlendMs } = balance.presentation;
const loop = { contact: 0, fadeMs: blendMs, layer: 'full', loop: true } as const;

const guard: AnimSetDef = {
  id: 'guard',
  actions: {
    idle: { ...loop, clip: 'Idle' },
    walk: { ...loop, clip: 'Walk', strideSpeed: 1.4 },
    run: { ...loop, clip: 'Run', strideSpeed: 3.6 },
    'guard-strike': { clip: 'Attack', contact: 0.5, fadeMs: attackBlendMs, layer: 'full', loop: false },
    death: { clip: 'Death', contact: 0, fadeMs: blendMs, layer: 'full', loop: false },
  },
};

export default guard;
