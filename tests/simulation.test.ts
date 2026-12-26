import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import {
  createProfile,
  createSimulation,
  emptyCommand,
  TICK_RATE,
  type PlayerCommand,
  type SimEvent,
} from '../src/sim';

const level = content.levels.get('test-yard');
const create = (seed = 1) => createSimulation({ level, seed, profile: createProfile(), content });
const command = (patch: Partial<PlayerCommand>): PlayerCommand => ({ ...emptyCommand(), ...patch });

function run(seed: number): string {
  const sim = create(seed);
  for (let t = 0; t < 600; t++) {
    const angle = t / 40;
    sim.step(command({ move: { x: Math.cos(angle), z: Math.sin(angle) }, aim: { x: 10, z: 8 }, sneak: t > 300 }));
  }
  return sim.stateHash();
}

describe('simulation', () => {
  it('gives the same state hash for the same seed and commands', () => {
    expect(run(1)).toBe(run(1));
    expect(run(1)).not.toBe(run(2));
  });

  it('spawns the level', () => {
    const { view } = create();
    expect(view.player.pos).toEqual(level.playerStart.pos);
    expect(view.actors.map((a) => a.defId)).toEqual(['bekci']);
    expect(view.lamps.every((l) => l.lit && l.wicks === 3)).toBe(true);
    expect(view.light.intensity.length).toBe(view.light.width * view.light.height);
    expect(view.light.bandAt(view.player.pos)).toBe(0);
  });

  it('runs and sneaks at the DESIGN speeds and faces the aim point', () => {
    for (const [sneak, speed] of [[false, 4.2], [true, 1.9]] as const) {
      const sim = create();
      const start = { ...sim.view.player.pos };
      const aim = { x: start.x, z: 0 };
      for (let t = 0; t < TICK_RATE; t++) sim.step(command({ move: { x: 1, z: 0 }, aim, sneak }));
      expect(sim.view.player.pos.x - start.x).toBeCloseTo(speed, 5);
      expect(sim.view.player.velocity.x).toBeCloseTo(speed, 5);
    }
    const sim = create();
    sim.step(command({ aim: { x: 3, z: 0 } }));
    expect(Math.abs(sim.view.player.facing)).toBeCloseTo(Math.PI);
  });

  it('collides with blockers while moving and emits footsteps', () => {
    const sim = create();
    const events: SimEvent[] = [];
    // Up the yard to z ≈ 7, level with the high wall.
    for (let t = 0; t < 72; t++) {
      sim.step(command({ move: { x: 0, z: -1 }, aim: { x: 3, z: 0 } }));
      events.push(...sim.drainEvents());
    }
    expect(sim.view.player.pos.z).toBeCloseTo(12 - 4.2 * 1.2);
    expect(events.filter((e) => e.type === 'footstep').length).toBeGreaterThan(3);
    expect(sim.drainEvents()).toEqual([]);
    for (let t = 0; t < 180; t++) sim.step(command({ move: { x: 1, z: 0 }, aim: { x: 20, z: 4 } }));
    expect(sim.view.player.pos.x).toBeCloseTo(8 - sim.view.player.radius);
  });

  it('applies upgrades and keeps them in the profile', () => {
    const sim = create();
    sim.applyUpgrade('long-ember');
    expect(() => sim.applyUpgrade('long-ember')).toThrow('max stacks');
    const profile = sim.snapshotProfile();
    expect(profile.upgrades).toEqual(['long-ember']);
    const next = createSimulation({ level, seed: 1, profile, content });
    expect(next.view.player.upgrades).toEqual(['long-ember']);
  });
});
