import { describe, expect, it } from 'vitest';
import type { LevelDef, TerrainPatch } from '../src/sim/contracts/level';
import { heightAt } from '../src/sim/world/terrain';
import { floorHeightAt, hasLineOfSight, moveCircle } from '../src/sim/world/collision';
import ramp from '../src/content/levels-next/tuz-rampa';
import { checkTerrain } from '../tools/terrainChecks';
import { floorRects } from '../src/content/environment/saltworks';
import { district } from '../src/content/environment/district';

describe('heightAt', () => {
  const rect = { x: 2, z: 3, w: 4, d: 8 };
  it('keeps the highest matching legacy floor, including flat rooms', () => {
    expect(heightAt({ floors: [] }, { x: 0, z: 0 })).toBe(0);
    const floors = [0.7, 0.15].map(y => ({ asset: 'floor/wood', rect, y }));
    expect(heightAt({ floors }, { x: 4, z: 6 })).toBe(0.7);
  });
  it('interpolates either direction in metres, including the top and foot', () => {
    const terrain: TerrainPatch[] = [{ kind: 'ramp', rect, axis: 'x', from: -1, to: 3 }];
    const level = { floors: [], terrain };
    expect([2, 3, 5, 6].map(x => heightAt(level, { x, z: 7 }))).toEqual([-1, 0, 2, 3]);
    expect(heightAt(level, { x: 6.01, z: 7 })).toBe(0);
    expect([7, 8, 10, 12, 16, 17].map(z => floorHeightAt(ramp, { x: 8, z }))).toEqual([2, 2, 1.5, 1, 0, 0]);
  });
  it('cuts a single base floor at patch boundaries without losing any area', () => {
    const tiles = floorRects({ x: 0, z: 0, w: 22, d: 21 }, ramp.terrain);
    expect(tiles.reduce((sum, t) => sum + t.w * t.d, 0)).toBe(22 * 21);
    // The eastern bank may split this ramp again at z=10. No tile may straddle its seams.
    const deck = tiles.filter(t => t.x < 10 && t.x + t.w > 6 && t.z < 16 && t.z + t.d > 8);
    expect(deck.every(t => t.x >= 6 && t.x + t.w <= 10 && t.z >= 8 && t.z + t.d <= 16)).toBe(true);
    expect(deck.reduce((area, t) => area + t.w * t.d, 0)).toBe(32);
  });
  it('rejects out-of-room, reversed, overlapping and partly exposed landings', () => {
    expect(checkTerrain(ramp)).toEqual([]);
    const broken: LevelDef = structuredClone(ramp);
    broken.terrain!.push({ kind: 'platform', rect, y: 1 }, { kind: 'platform', rect: { ...rect, x: -1 }, y: 2 });
    const problems = checkTerrain(broken);
    expect(problems).toContain('invalid terrain patch 6');
    expect(problems).toContain('overlapping terrain patch 5');
    const reversed = structuredClone(ramp);
    Object.assign(reversed.terrain[2]!, { from: 0, to: 2 });
    expect(checkTerrain(reversed).some(s => s.includes('unguarded terrain edge'))).toBe(true);
    const gap = structuredClone(ramp);
    gap.blockers[0]!.rect.d -= 0.02;
    expect(checkTerrain(gap).some(s => s.includes('unguarded terrain edge'))).toBe(true);
  });
  it('stops bodies at the embrasure, but only the cheeks interrupt the shot', () => {
    const lamp = ramp.lamps[0]!.pos;
    expect(hasLineOfSight(ramp, ramp.playerStart.pos, lamp)).toBe(true);
    expect(hasLineOfSight(ramp, { x: 13.8, z: 11 }, lamp)).toBe(false);
    expect(moveCircle(ramp, ramp.playerStart.pos, { x: 0, z: -7 }, 0.4).z).toBeCloseTo(10.4);
  });
  it('seats glass, props, secrets, walls and sloping decks on the same surface', () => {
    const pieces = district(ramp);
    for (const asset of ['lampGlass', 'stone', 'pail']) {
      expect(pieces.some(p => p.asset === asset && p.y === 2)).toBe(true);
    }
    expect(pieces.find(p => p.asset === 'scroll')?.y).toBeCloseTo(2.012);
    const deck = pieces.find(p => p.asset === 'floor/wood' && p.slope)!;
    expect(deck.slope).toEqual({ axis: 'z', rise: -0.25 });
    expect(deck.y + deck.size![1]).toBeCloseTo(heightAt(ramp, deck));
  });
});
