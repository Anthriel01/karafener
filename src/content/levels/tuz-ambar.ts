import names from '../strings/tr/levels';
import { rectContains } from '../../core/geometry';
import type { BlockerDef, LevelDef } from '../../sim/contracts/level';
import type { Vec2 } from '../../core/math';

const start = { x: 12, z: 17.5 };
const shutter: BlockerDef = { skin: 'salt/shutter', height: 'high', rect: { x: 10.5, z: 12, w: 3, d: 0.6 } };

// The winch is on the inside face. Rebuild from the profile after a death, never mutate the shared room.
export const shortcut = {
  id: 'tuz-ambar/kepenk',
  trigger: { x: 10.5, z: 10.35, w: 3, d: 1.65 },
  gate: shutter,
  reached(pos: Vec2) { return rectContains(this.trigger, pos); },
};

const store: LevelDef = {
  id: 'tuz-ambar', name: names['level.tuz-ambar.name'][0], theme: 'saltworks', size: { w: 24, d: 20 },
  floors: [
    { asset: 'floor/wood', rect: { x: 5, z: 0, w: 14, d: 12.6 } },
    { asset: 'floor/salt', rect: { x: 0, z: 0, w: 5, d: 12.6 } },
    { asset: 'floor/stone', rect: { x: 19, z: 0, w: 5, d: 12.6 } },
    { asset: 'floor/stone', rect: { x: 0, z: 12.6, w: 24, d: 7.4 } },
  ],
  shortcuts: [shortcut],
  blockers: [
    // Cutaway store. The west door lands behind the stock, the east door leads straight to the scales.
    { skin: 'salt/store', height: 'high', rect: { x: 5, z: 0, w: 0.6, d: 4 } },
    { skin: 'salt/store', height: 'high', rect: { x: 5, z: 7, w: 0.6, d: 5 } },
    { skin: 'salt/store', height: 'high', rect: { x: 18.4, z: 0, w: 0.6, d: 7.7 } },
    { skin: 'salt/store', height: 'high', rect: { x: 18.4, z: 10.7, w: 0.6, d: 1.3 } },
    { skin: 'salt/store', height: 'high', rect: { x: 5, z: 12, w: 5.5, d: 0.6 } },
    shutter,
    { skin: 'salt/store', height: 'high', rect: { x: 13.5, z: 12, w: 5.5, d: 0.6 } },
    { skin: 'salt/shed', height: 'high', rect: { x: 0, z: 0, w: 4.25, d: 3 } },
    { skin: 'salt/heap', height: 'high', rect: { x: 0.1, z: 6.5, w: 2.5, d: 4.2 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 2.8, z: 11.8, w: 1.95, d: 3.25 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 5.9, z: 0.15, w: 3.65, d: 1.2 } },
    { skin: 'bales/tarred', height: 'high', rect: { x: 8.45, z: 3.2, w: 1.48, d: 4.35 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 5.8, z: 8.7, w: 3.8, d: 2.9 } },
    { skin: 'goods/weighing', height: 'low', rect: { x: 13.65, z: 6.8, w: 2.1, d: 1.75 } },
    { skin: 'goods/crates', height: 'high', rect: { x: 14.5, z: 2.15, w: 3.5, d: 1.85 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 15.5, z: 10.65, w: 2.5, d: 1.22 } },
    { skin: 'salt/heap', height: 'high', rect: { x: 19.2, z: 2.6, w: 2.85, d: 3.55 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 22.5, z: 8.2, w: 1.5, d: 3.6 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 20.9, z: 14.2, w: 3, d: 2.68 } },
    { skin: 'goods/crates', height: 'low', rect: { x: 6.2, z: 14.3, w: 3.15, d: 1.25 } },
    { skin: 'salt/heap', height: 'low', rect: { x: 14.65, z: 13.25, w: 3.35, d: 2.2 } },
    { skin: 'goods/cart', height: 'low', rect: { x: 4.3, z: 18.1, w: 3.24, d: 1.88 } },
    { skin: 'goods/casks', height: 'low', rect: { x: 16.75, z: 18.75, w: 3.2, d: 1.25 } },
  ],
  props: [
    { asset: 'chain', pos: { x: 12, z: 11.4 } }, { asset: 'rope', pos: { x: 10.1, z: 13.15 } },
    { asset: 'pail', pos: { x: 6.55, z: 8.35 } }, { asset: 'spade', pos: { x: 7.35, z: 8.35 }, rot: 1.2 },
    { asset: 'sack', pos: { x: 16.15, z: 7 } }, { asset: 'sack', pos: { x: 16.65, z: 7.3 }, scale: 0.9 },
    { asset: 'jar', pos: { x: 13.9, z: 2.6 } }, { asset: 'rope', pos: { x: 23.1, z: 6.4 } },
    { asset: 'pail', pos: { x: 14.25, z: 14.4 } }, { asset: 'sack', pos: { x: 9.7, z: 15.25 } },
  ],
  lamps: [
    { id: 'tavan', rope: true, type: 'street-lamp', pos: { x: 12.85, z: 5.45 }, keeper: 'sayman' },
    { id: 'iskele', type: 'wall-lamp', pos: { x: 20.25, z: 10.95 }, keeper: 'rihtim' },
    { id: 'kurutma', type: 'wall-lamp', pos: { x: 3.75, z: 7.7 }, keeper: 'sayman' },
  ],
  curfew: { bellAtMs: 46000 },
  screens: [
    { id: 'yoklama', kind: 'kafes', rect: { x: 9.96, z: 3.2, w: 0.2, d: 5.25 } },
    { id: 'kanat', kind: 'perde', rect: { x: 13.65, z: 5.8, w: 4.75, d: 0.18 } },
    { id: 'sayim', kind: 'perde', rect: { x: 6.15, z: 13.85, w: 3.6, d: 0.18 } },
  ],
  spawns: [
    { id: 'demir', def: 'zirhli', pos: { x: 11.55, z: 3.85 }, facing: 0, patrol: [
      { pos: { x: 11.55, z: 3.85 }, waitMs: 2500, look: 0 },
      { pos: { x: 11.55, z: 9.6 }, waitMs: 1800, look: 1.57 },
      { pos: { x: 16.9, z: 9.6 }, waitMs: 1500, look: 1.57 },
      { pos: { x: 11.55, z: 9.6 }, waitMs: 800, look: -1.57 },
    ] },
    { id: 'sayman', def: 'bekci', pos: { x: 7, z: 5.45 }, facing: -1.57, patrol: [
      { pos: { x: 7, z: 5.45 }, waitMs: 2100, look: -1.57 },
      { pos: { x: 7, z: 2.2 }, waitMs: 950, look: 1.57 },
      { pos: { x: 11, z: 2.2 }, waitMs: 2100, look: 1.57 },
      { pos: { x: 7, z: 2.2 }, waitMs: 550, look: 0 },
    ] },
    { id: 'rihtim', def: 'bekci', pos: { x: 20, z: 14 }, facing: Math.PI, patrol: [
      { pos: { x: 20, z: 14 }, waitMs: 2550, look: -1.57 },
      { pos: { x: 20.85, z: 7.25 }, waitMs: 2300, look: 1.57 },
      { pos: { x: 20, z: 9.1 }, waitMs: 1250, look: -1.57 },
    ] },
  ],
  playerStart: { pos: start, facing: Math.PI },
  exits: [{ rect: { x: 10.7, z: 0, w: 2.6, d: 1.5 }, to: 'gumruk-vardiya' }],
  checkpoints: [{ id: 'ambar', pos: start }],
  secrets: [{ id: 'terazi', pos: { x: 20.35, z: 1.25 } }],
};

export const storeFor = (shortcuts: readonly string[]): LevelDef => shortcuts.includes(shortcut.id)
  ? { ...store, blockers: store.blockers.filter(b => b !== shutter) }
  : store;

export default store;
