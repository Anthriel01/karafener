import type { BlockerDef, ConduitDef, HammerDef, LevelDef, ScreenDef, SpawnDef } from '../../sim/contracts/level';
import names from '../strings/tr/levels';

type RoomId = keyof typeof names extends `level.${infer Id}.name` ? Id : never;
export const pos = (x: number, z: number) => ({ x, z });
export const floor = (type: string, x: number, z: number, w: number, d: number) =>
  ({ asset: 'floor/' + type, rect: { x, z, w, d } });
export const high = (skin: string, x: number, z: number, w: number, d: number): BlockerDef =>
  ({ skin, height: 'high', rect: { x, z, w, d } });
export const low = (skin: string, x: number, z: number, w: number, d: number): BlockerDef =>
  ({ skin, height: 'low', rect: { x, z, w, d } });
export const screen = (kind: ScreenDef['kind'], id: string, x: number, z: number, w: number, d: number) =>
  ({ kind, id, rect: { x, z, w, d } });
export const lamp = (id: string, x: number, z: number, keeper?: string, rope = false) =>
  ({ id, type: rope ? 'street-lamp' : 'wall-lamp', pos: pos(x, z), keeper, rope });
export const hammer = (id: string, x: number, z: number, periodMs: number, windowMs: number, radius: number): HammerDef =>
  ({ id, pos: pos(x, z), periodMs, windowMs, radius });
export const conduit = (id: string, x: number, z: number, bx: number, bz: number): ConduitDef =>
  ({ id, a: pos(x, z), b: pos(bx, bz) });
export const prop = (asset: string, x: number, z: number, rot = 0, scale = 1) => ({ asset, pos: pos(x, z), rot, scale });
export const patrol = (id: string, def: string, ...path: [number, number, number, number][]): SpawnDef => {
  const points = path.map(([x, z, waitMs, look]) => ({ pos: pos(x, z), waitMs, look }));
  return { id, def, pos: points[0]!.pos, facing: points[0]!.look, patrol: points };
};

export function room(id: RoomId, theme: string, w: number, d: number, to: RoomId | 'end',
  gateX = w / 2, startX = w / 2, boss = false) {
  const start = pos(startX, d - 1.6);
  return {
    id, name: names[`level.${id}.name`][0], theme, size: { w, d },
    playerStart: { pos: start, facing: Math.PI },
    exits: [{ rect: { x: gateX - 1.35, z: 0, w: 2.7, d: 1.45 }, to, requires: boss ? 'boss' : 'none' }],
    checkpoints: [{ id: id + '-kapi', pos: start }],
  } satisfies Partial<LevelDef>;
}
