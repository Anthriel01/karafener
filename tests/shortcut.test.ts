import { describe, expect, it } from 'vitest';
import { readSave, SAVE_VERSION } from '../src/app/save';
import { createVariants } from '../src/app/variants';
import { content } from '../src/content';
import { shortcut, storeFor } from '../src/content/levels/tuz-ambar';
import { emptyCommand } from '../src/sim/contracts/input';
import type { PlayerState } from '../src/sim/contracts/state';
import { createSimulation } from '../src/sim/createSimulation';
import { createProfile } from '../src/sim/progression';
import { hasLineOfSight } from '../src/sim/world/collision';

const inside = { x: 12, z: 11.2 };
const outside = { x: 12, z: 13.4 };

function stand(shortcuts: string[] = []) {
  const level = storeFor(shortcuts);
  const sim = createSimulation({ level, seed: 3, profile: { ...createProfile(), shortcuts }, content });
  const go = (p: { x: number; z: number }) => {
    const player = sim.view.player as PlayerState;
    Object.assign(player.pos, p);
    Object.assign(player.prevPos, p);
    sim.step(emptyCommand());
  };
  return { level, sim, go };
}

describe('tuz-ambar shutter', () => {
  it('stays shut against the yard', () => {
    const { sim, go } = stand();
    go(outside);
    expect(sim.view.level.blockers).toContain(shortcut.gate);
    expect(hasLineOfSight(sim.view.level, outside, inside)).toBe(false);
    expect(sim.snapshotProfile().shortcuts).toEqual([]);
  });

  it('opens from inside, books the shortcut and leaves the shared room alone', () => {
    const { level, sim, go } = stand();
    sim.drainEvents();
    go(inside);
    expect(sim.view.level.blockers).not.toContain(shortcut.gate);
    expect(level.blockers).toContain(shortcut.gate);
    expect(hasLineOfSight(sim.view.level, outside, inside)).toBe(true);
    expect(sim.drainEvents().filter((e) => e.type === 'shortcut:opened')).toHaveLength(1);
    go(inside);
    expect(sim.snapshotProfile().shortcuts).toEqual([shortcut.id]);
  });

  it('is open on the next visit', () => {
    const first = stand();
    first.go(inside);
    const next = stand(first.sim.snapshotProfile().shortcuts);
    expect(next.sim.view.level.blockers).not.toContain(shortcut.gate);
    next.sim.drainEvents();
    next.go(inside);
    expect(next.sim.drainEvents().some((e) => e.type === 'shortcut:opened')).toBe(false);
    expect(next.sim.snapshotProfile().shortcuts).toEqual([shortcut.id]);
  });
});

describe('tuz-ambar shutter in the save', () => {
  const stored = (profile: Record<string, unknown>) =>
    JSON.stringify({
      version: SAVE_VERSION,
      run: { levelId: 'tuz-ambar', profile, stats: {}, met: [], seed: 1, attempts: {}, shades: {}, beaten: [], shifts: [] },
    });

  it('keeps the opened shutter through a write and a read', () => {
    const first = stand();
    first.go(inside);
    const read = readSave(stored({ ...first.sim.snapshotProfile() }));
    const room = createVariants(content)('tuz-ambar', { beaten: [], shortcuts: read?.run?.profile.shortcuts ?? [] });
    expect(room.blockers).not.toContain(shortcut.gate);
  });

  it('reads a profile written without the list as a shut shutter', () => {
    const { shortcuts: _, ...old } = createProfile();
    const read = readSave(stored(old));
    expect(read?.run?.profile.shortcuts).toEqual([]);
    const room = createVariants(content)('tuz-ambar', { beaten: [], shortcuts: [] });
    expect(room.blockers).toContain(shortcut.gate);
  });
});
