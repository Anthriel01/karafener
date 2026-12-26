import type { LevelDef } from '../../sim/contracts/level';
import { yardFor, type Shift, type ShiftRoom } from '../levels-next/shifts';
import names from '../strings/tr/levels';

// A return visit. Keep the gate guard and his light, change the scale and arcade patrols.
export function nightYardFor(lastAbsorbed?: Shift): ShiftRoom {
  const yard = yardFor(lastAbsorbed);
  const spawns: LevelDef['spawns'] = [
    yard.spawns[0]!,
    { id: 'kantar', def: 'zirhli', pos: { x: 12.4, z: 5.1 }, facing: 0, patrol: [
      { pos: { x: 12.4, z: 5.1 }, waitMs: 2200, look: 1.57 },
      { pos: { x: 12.4, z: 11.5 }, waitMs: 1650, look: -1.57 },
      { pos: { x: 7.8, z: 11.5 }, waitMs: 850, look: 0 },
      { pos: { x: 12.4, z: 11.5 }, waitMs: 1000, look: 1.57 },
    ] },
    { id: 'gezici', def: 'fenerci', pos: { x: 20.2, z: 10.6 }, facing: Math.PI, patrol: [
      { pos: { x: 20.2, z: 5.3 }, waitMs: 1600, look: 1.57 },
      { pos: { x: 16.6, z: 5.3 }, waitMs: 1000, look: -1.57 },
      { pos: { x: 16.6, z: 10.6 }, waitMs: 1200, look: 0 },
      { pos: { x: 20.2, z: 10.6 }, waitMs: 800, look: 0 },
    ] },
  ];
  return {
    ...yard, id: 'gumruk-vardiya', name: names['level.gumruk-vardiya.name'][0],
    curfew: { bellAtMs: 0 }, spawns, hints: [],
    lamps: yard.lamps.map(lamp => ({ ...lamp, keeper: 'kapi' })),
    screens: [
      { id: 'yoklama', kind: 'kafes', rect: { x: 5.98, z: 7.6, w: 0.26, d: 1.9 } },
      { id: 'darp', kind: 'perde', rect: { x: 13.7, z: 10.05, w: 0.2, d: 2.4 } },
    ],
    exits: [{ ...yard.exits[0]!, to: 'dokum-avlu' }],
    checkpoints: [{ id: 'vardiya', pos: yard.playerStart.pos }],
    secrets: [{ id: 'zimmet', pos: { x: 1.1, z: 1.3 } }],
  };
}

export default nightYardFor();
