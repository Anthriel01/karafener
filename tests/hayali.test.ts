import { describe, expect, it } from 'vitest';
import { distance, type Vec2 } from '../src/core/math';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand } from '../src/sim';
import { brainKey } from '../src/sim/bosses/state';
import type { LevelDef } from '../src/sim/contracts/level';
import type { SimWorld } from '../src/sim/contracts/world';
import { createRig, ticks, type Rig } from './helpers/rig';

const h = content.balance.late.hayali;

// Its real room: a curtain along z = 9 from x 5.5 to 18.5, two lamps behind it and two in front.
const perde = content.levels.get('perde-sahnesi');

interface Setup {
  at?: Vec2;
  boss?: Vec2;
  level?: Partial<LevelDef>;
  seed?: number;
}

/** The stage. The boss has not noticed anyone unless a test wakes it. */
function stage({ at = { x: 12, z: 13 }, boss = { x: 12, z: 5 }, level = {}, seed = 1 }: Setup = {}) {
  return createRig({
    seed,
    level: {
      size: perde.size,
      blockers: perde.blockers,
      screens: perde.screens,
      lamps: perde.lamps,
      playerStart: { pos: at, facing: Math.PI },
      spawns: [{ id: 'boss', def: 'hayali', pos: boss, facing: 0 }],
      ...level,
    },
  });
}

const boss = (rig: Rig) => rig.actor();
const view = (rig: Rig) => rig.world.shadowStage!;
const shadow = (rig: Rig) => view(rig).shadow;
const attacks = (rig: Rig) => rig.of('attack:started').filter((e) => e.actorId === boss(rig).id).map((e) => e.attackId);

function hit(rig: Rig, damage: number, attackId = 'dagger-1'): number {
  const before = boss(rig).hp;
  rig.world.emit('request:damage', {
    sourceId: rig.player.id,
    targetId: boss(rig).id,
    attackId,
    damage,
    hitstopMs: 0,
    kind: 'melee',
  });
  return before - boss(rig).hp;
}

function toPhase(rig: Rig, phase: number): void {
  for (let i = 0; i < 60 && boss(rig).phase < phase; i++) {
    hit(rig, 999);
    rig.step();
  }
  expect(boss(rig).phase).toBe(phase);
  rig.events.length = 0;
}

/** Q at a point: hold, then let go. */
function swallow(rig: Rig, pos: Vec2): void {
  rig.run(3, { absorb: true, aim: pos });
  rig.step({ aim: pos });
}

/** Keeps the boss where it stands and out of the fight, so only the shadow acts. */
function still(rig: Rig, n: number, patch: Parameters<Rig['step']>[0] = {}): void {
  for (let i = 0; i < n; i++) {
    Object.assign(boss(rig).state.get(brainKey), { engaged: false, hits: 0 });
    rig.step(patch);
  }
}

const lamp = (rig: Rig, id: string) => rig.world.lamp(id)!;

describe('behind the cloth', () => {
  it('shows only while the lamp behind it burns', () => {
    const rig = stage({ boss: { x: 8, z: 6 } });
    rig.step();
    expect(view(rig)).toMatchObject({ veiled: false, backlightLampId: 'arka-sol' });
    expect(boss(rig).veiled).toBe(false);
    rig.world.snuffLamp('arka-sol', boss(rig).id);
    rig.step();
    expect(view(rig)).toMatchObject({ veiled: true, backlightLampId: null });
    // On the same side there is no cloth between.
    rig.player.pos = { x: 8, z: 4 };
    rig.step();
    expect(view(rig).veiled).toBe(false);
  });

  it('takes a quarter until its strings are cut by swallowing that lamp', () => {
    const rig = stage({ at: { x: 8, z: 9.7 }, boss: { x: 8, z: 6 } });
    still(rig, 2);
    expect(hit(rig, 20)).toBe(5);
    rig.player.pos = { x: 8, z: 9.7 };
    swallow(rig, lamp(rig, 'arka-sol').pos);
    rig.run(2);
    expect(lamp(rig, 'arka-sol').lit).toBe(false);
    expect(rig.of('boss:mechanic').filter((e) => e.mechanicId === 'cut-strings' && e.stage === 'start')).toHaveLength(1);
    expect(boss(rig).action?.id).toBe('stagger');
    expect(hit(rig, 12)).toBe(24);
    expect(hit(rig, 12)).toBe(12);
    rig.run(ticks(h.windowMs) + 5);
    expect(hit(rig, 12)).toBe(3);
  });

  it('does not open for a lamp that is not behind it', () => {
    const rig = stage({ at: { x: 8, z: 12 }, boss: { x: 8, z: 6 } });
    still(rig, 2);
    swallow(rig, lamp(rig, 'on-sol').pos);
    rig.run(2);
    expect(lamp(rig, 'on-sol').lit).toBe(false);
    expect(hit(rig, 20)).toBe(5);
  });
});

describe('the stolen shadow', () => {
  it('repeats in the mirror what was done in light, three seconds later', () => {
    const rig = stage({ at: { x: 10, z: 12 } });
    rig.light(2);
    still(rig, 60, { move: { x: 1, z: 0 } });
    expect(shadow(rig)).toBeNull();
    still(rig, ticks(h.shadowDelayMs[0]) - 30);
    const at = shadow(rig)!.pos;
    // Half a second into the walk, on the other side of the curtain (z = 9).
    expect(at.x).toBeCloseTo(12.1, 0);
    expect(at.z).toBeCloseTo(6, 1);
  });

  it('freezes where it was while its owner is in the dark', () => {
    const rig = stage({ at: { x: 10, z: 12 } });
    rig.light(2);
    still(rig, ticks(h.shadowDelayMs[0]) + 30);
    rig.light(0);
    still(rig, ticks(h.shadowDelayMs[0]) + 10);
    const at = { ...shadow(rig)!.pos };
    still(rig, 60, { move: { x: 1, z: 0 } });
    still(rig, ticks(h.shadowDelayMs[0]));
    expect(shadow(rig)!.pos).toEqual(at);
    expect(shadow(rig)!.frozen).toBe(true);
  });

  it('strikes where the blade was swung, three seconds later', () => {
    const rig = stage({ at: { x: 8, z: 12 } });
    rig.light(2);
    still(rig, 30);
    // One cut towards the curtain: the mirror cuts towards it from the far side.
    rig.press('attack', 1, { aim: { x: 8, z: 9 } });
    still(rig, 60, { aim: { x: 8, z: 9 } });
    rig.player.pos = { x: 8, z: 7 };
    rig.events.length = 0;
    still(rig, ticks(h.shadowDelayMs[0]));
    expect(rig.of('shadow:attack')).toHaveLength(1);
    expect(rig.player.hp).toBe(100 - h.shadowDamage);
  });

  it('learns nothing of what was done in the dark', () => {
    const rig = stage({ at: { x: 8, z: 12 } });
    still(rig, 30);
    rig.press('attack', 60, { aim: { x: 8, z: 9 } });
    still(rig, ticks(h.shadowDelayMs[0]) + 60);
    expect(rig.of('shadow:attack')).toHaveLength(0);
    expect(shadow(rig)).toBeNull();
  });
});

describe('each act has its answer', () => {
  it('swallows its own side: go to the other one', () => {
    const run = (cross: boolean) => {
      const rig = stage({ at: { x: 4.4, z: 7 }, boss: { x: 8, z: 5 } });
      boss(rig).intent.attack = 'hayali-swallow';
      rig.run(ticks(300));
      expect(rig.of('curtain:ripple')).toHaveLength(1);
      // Past the end of the cloth, the way round is open.
      if (cross) rig.run(ticks(700), { move: { x: 0, z: 1 } });
      rig.run(ticks(1600));
      return rig.player.hp;
    };
    expect(run(false)).toBe(100 - h.heavyDamage);
    expect(run(true)).toBe(100);
  });

  it('changes sides with a tell', () => {
    const rig = stage({ boss: { x: 8, z: 5 } });
    boss(rig).intent.attack = 'hayali-swap';
    rig.run(ticks(1200));
    expect(rig.of('hayali:swapped')).toHaveLength(1);
    expect(boss(rig).pos.z).toBeGreaterThan(9);
    expect(distance(boss(rig).pos, rig.player.pos)).toBeGreaterThan(1.5);
  });

  it('sews no more than two puppets', () => {
    const rig = stage({ boss: { x: 8, z: 5 } });
    for (let i = 0; i < 2; i++) {
      boss(rig).intent.attack = 'hayali-puppets';
      rig.run(ticks(2500));
    }
    expect(rig.world.actors.filter((a) => a.defId === 'golge' && a.alive)).toHaveLength(h.puppets);
    // Sewn again, a slot keeps its name: its experience is claimed once.
    for (const puppet of rig.world.actors.filter((a) => a.defId === 'golge')) puppet.alive = false;
    boss(rig).intent.attack = 'hayali-puppets';
    rig.run(ticks(2500));
    const names = rig.world.actors.filter((a) => a.defId === 'golge').map((a) => a.spawnId);
    expect(names).toHaveLength(2 * h.puppets);
    expect(new Set(names).size).toBe(h.puppets);
  });

  it('keeps its lamps burning, wicks or no wicks', () => {
    const rig = stage();
    for (const l of rig.world.lamps) {
      l.wicks = 0;
      rig.world.snuffLamp(l.id, rig.player.id);
    }
    rig.run(ticks(h.relightEveryMs) * 4 + 30);
    expect(rig.world.lamps.every((l) => l.lit)).toBe(true);
  });
});

describe('the fight itself', () => {
  /** A player who has been seen, stands in front and does nothing. */
  function watched(rig: Rig, n: number): number[] {
    const sides: number[] = [];
    for (let i = 0; i < n; i++) {
      // The rig has no eyes: tell it where the player is, as perception would.
      boss(rig).state.get(brainKey).engaged = true;
      boss(rig).lastKnown = { ...rig.player.pos };
      rig.player.hp = 100;
      rig.step();
      const side = Math.sign(boss(rig).pos.z - 9);
      if (side !== sides.at(-1)) sides.push(side);
    }
    return sides;
  }

  it('keeps the cloth between, then steps through to strike, and back again', () => {
    const rig = stage({ at: { x: 12, z: 12 }, boss: { x: 12, z: 5 } });
    const sides = watched(rig, ticks(h.veilMs + h.nearMs + h.veilMs));
    expect(sides.slice(0, 3)).toEqual([-1, 1, -1]);
    expect(attacks(rig).some((id) => id === 'hayali-thrust' || id === 'hayali-sweep')).toBe(true);
    expect(attacks(rig)).toContain('hayali-puppets');
  });

  it('takes its side only when the player has a way across at hand', () => {
    const swallows = (at: Vec2) => {
      const rig = stage({ at, boss: { x: 8, z: 6 } });
      watched(rig, ticks(h.veilMs + h.nearMs));
      return attacks(rig).filter((id) => id === 'hayali-swallow').length;
    };
    expect(swallows({ x: 12, z: 16 })).toBe(0);
    expect(swallows({ x: 4.6, z: 10.5 })).toBeGreaterThan(0);
  });

  it('can be beaten with an empty lantern: a lamp, a blade, and one Q', () => {
    const rig = stage({ at: { x: 8, z: 10 }, boss: { x: 8, z: 6 } });
    rig.player.embers = 0;
    still(rig, 2);
    swallow(rig, lamp(rig, 'arka-sol').pos);
    rig.run(2);
    expect(boss(rig).action?.id).toBe('stagger');
    for (let i = 0; i < 200 && boss(rig).phase < 3; i++) {
      hit(rig, 999);
      rig.step();
    }
    rig.run(10);
    const echo = rig.world.echoes.find((e) => e.id === 'finale:shadow')!;
    rig.player.pos = { x: echo.pos.x, z: echo.pos.z + 1 };
    swallow(rig, echo.pos);
    rig.run(ticks(h.lampsOutEveryMs * 8));
    expect(boss(rig).alive).toBe(false);
  });
});

describe('acts', () => {
  it('cannot be skipped by a burst', () => {
    const rig = stage();
    rig.step();
    for (let i = 0; i < 20; i++) hit(rig, 999);
    expect(boss(rig).hp).toBeCloseTo(0.66 * h.hp);
  });

  it('tears the middle cloth and quickens the shadow from 66 %', () => {
    const rig = stage({ at: { x: 10, z: 12 } });
    toPhase(rig, 1);
    expect(rig.world.screens.filter((s) => s.torn).map((s) => s.id)).toEqual(['orta']);
    rig.light(2);
    still(rig, ticks(h.shadowDelayMs[1]) + 10);
    expect(shadow(rig)).not.toBeNull();
  });

  it('leaves one lamp from 30 %, mirrors at once, and opens only to a blade out of the dark', () => {
    const rig = stage({ at: { x: 8, z: 12 }, boss: { x: 16, z: 5 } });
    toPhase(rig, 2);
    expect(rig.world.lamps.filter((l) => l.lit).map((l) => l.id)).toEqual(['on-sol']);
    rig.light(2);
    still(rig, 3);
    expect(shadow(rig)!.pos.z).toBeCloseTo(6, 1);

    // Swallowing a lamp no longer cuts anything.
    still(rig, 1);
    swallow(rig, lamp(rig, 'on-sol').pos);
    rig.run(2);
    expect(boss(rig).action?.id).not.toBe('stagger');

    // The shadow stays where the light left it; its owner comes to it unseen.
    rig.light(0);
    still(rig, 5);
    rig.player.pos = { x: 8, z: 4.9 };
    still(rig, 5, { aim: { x: 8, z: 6 } });
    rig.press('attack', 20, { aim: { x: 8, z: 6 } });
    expect(rig.of('shadow:struck')).toHaveLength(1);
    expect(boss(rig).action?.id).toBe('stagger');
    expect(hit(rig, 12)).toBe(24);
  });
});

describe('the last shadow', () => {
  function kneel(): Rig {
    const rig = stage({ at: { x: 8, z: 12 }, boss: { x: 8, z: 10.5 } });
    toPhase(rig, 2);
    for (let i = 0; i < 80 && boss(rig).phase < 3; i++) {
      hit(rig, 999);
      rig.step();
    }
    return rig;
  }

  it('cannot be finished with a blade', () => {
    const rig = kneel();
    expect(boss(rig).phase).toBe(3);
    for (let i = 0; i < 20; i++) hit(rig, 999);
    rig.run(120);
    expect(boss(rig)).toMatchObject({ alive: true, hp: 1 });
    expect(boss(rig).action?.id).toBe('kneel');
    expect(rig.of('boss:finale')).toMatchObject([{ stage: 'kneel' }]);
    const knelt = rig.of('boss:finale')[0]!.tick;
    expect(rig.of('attack:started').filter((e) => e.actorId === boss(rig).id && e.tick > knelt)).toEqual([]);
    expect(rig.world.echoes.map((e) => e.id)).toContain('finale:shadow');
  });

  it('ends when the player swallows their own shadow: the city goes dark, lamp by lamp', () => {
    const rig = kneel();
    rig.run(10);
    const echo = rig.world.echoes.find((e) => e.id === 'finale:shadow')!;
    rig.player.pos = { x: echo.pos.x, z: echo.pos.z + 2 };
    rig.world.relightLamp('arka-sol', null);
    swallow(rig, echo.pos);
    rig.run(ticks(h.lampsOutEveryMs * 6));
    expect(rig.of('boss:finale').map((e) => e.stage)).toEqual(expect.arrayContaining(['absorbed', 'lamp-out', 'done']));
    expect(rig.world.lamps.some((l) => l.lit)).toBe(false);
    expect(boss(rig).alive).toBe(false);
  });
});

describe('determinism (whole simulation)', () => {
  const play = (seed: number) => {
    const sim = createSimulation({ level: perde, seed, profile: createProfile(), content });
    const world = sim.view as SimWorld;
    Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
    const seen: string[] = [];
    for (let t = 0; t < 2400; t++) {
      sim.step({
        ...emptyCommand(),
        aim: world.actors[0]!.pos,
        move: { x: Math.sin(t / 90), z: Math.cos(t / 120) },
        attack: t % 25 === 0,
        dash: t % 170 === 0,
      });
      for (const e of sim.drainEvents()) if (e.type === 'attack:started') seen.push(e.attackId);
    }
    return { hash: sim.stateHash(), seen };
  };

  it('gives the same fight for the same seed and commands', () => {
    const first = play(7);
    expect(first.seen.some((id) => id.startsWith('hayali'))).toBe(true);
    expect(play(7)).toEqual(first);
    expect(play(8).hash).not.toBe(first.hash);
  });
});
