/** Owner: engineer C. Clip names are placeholders until they are checked against the real GLB. */
import type { AnimSetDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const { blendMs, attackBlendMs } = balance.presentation;
const loop = { contact: 0, fadeMs: blendMs, layer: 'full', loop: true } as const;
const strike = { contact: 0.4, fadeMs: attackBlendMs, layer: 'full', loop: false } as const;

const player: AnimSetDef = {
  id: 'player',
  actions: {
    idle: { ...loop, clip: 'Idle' },
    sneak: { ...loop, clip: 'Sneak', strideSpeed: balance.player.sneakSpeed },
    walk: { ...loop, clip: 'Walk', strideSpeed: 1.6 },
    run: { ...loop, clip: 'Run', strideSpeed: balance.player.runSpeed },
    'dagger-1': { ...strike, clip: 'Attack1' },
    'dagger-2': { ...strike, clip: 'Attack2' },
    'dagger-3': { ...strike, clip: 'Attack3' },
    takedown: { ...strike, clip: 'Takedown' },
    death: { clip: 'Death', contact: 0, fadeMs: blendMs, layer: 'full', loop: false },
  },
};

export default player;
