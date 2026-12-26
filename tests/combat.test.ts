import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand, type SimEvent } from '../src/sim';
import { sensesKey } from '../src/sim/contracts/senses';
import type { SimWorld } from '../src/sim/contracts/world';
import { createRig, fixtureLevel, guardAhead, PLAYER_START, ticks, type Rig } from './helpers/rig';

const withGuard = (dz = 1) => createRig({ level: { spawns: [guardAhead(dz)] } });

/** An alerted guard never takedowns, so the combo plays out. */
function alerted(rig: Rig): Rig {
  rig.actor().awareness = 'alerted';
  return rig;
}

/** Action id of every tick while pressing attack on the given ticks. */
function timeline(rig: Rig, presses: number[], length: number): (string | null)[] {
  const out: (string | null)[] = [];
  for (let t = 0; t < length; t++) {
    rig.step({ attack: presses.includes(t) });
    out.push(rig.player.action ? `${rig.player.action.id}:${rig.player.action.phase}` : null);
  }
  return out;
}

describe('dagger combo', () => {
  it('runs windup, active and recover on the exact ticks', () => {
    const t = timeline(createRig(), [0], 25);
    expect(t[0]).toBe('dagger-1:windup');
    expect(t[5]).toBe('dagger-1:windup');
    expect(t[6]).toBe('dagger-1:active');
    expect(t[8]).toBe('dagger-1:active');
    expect(t[9]).toBe('dagger-1:recover');
    expect(t[19]).toBe('dagger-1:recover');
    expect(t[20]).toBeNull();
  });

  it('chains three hits from the recovery and then starts over', () => {
    const t = timeline(createRig(), [0, 10, 24, 40], 80);
    expect(t[13]).toBe('dagger-1:recover');
    expect(t[14]).toBe('dagger-2:windup');
    expect(t[28]).toBe('dagger-3:windup');
    // The finisher cannot be chained out of: a press during it is forgotten after 150 ms.
    expect(t.slice(28, 64).every((a) => a === null || a.startsWith('dagger-3'))).toBe(true);
    expect(t[64]).toBeNull();
    expect(t.slice(64).filter((a) => a !== null)).toEqual([]);
  });

  it('continues the chain for a moment after a hit has fully recovered', () => {
    expect(timeline(createRig(), [0, 30], 31)[30]).toBe('dagger-2:windup');
    expect(timeline(createRig(), [0, 60], 61)[60]).toBe('dagger-1:windup');
  });

  it('remembers an early press for 150 ms only', () => {
    // Dagger-3 is busy for ~600 ms; only the press inside the last 150 ms survives it.
    const late = timeline(createRig(), [0, 10, 24, 58], 70);
    expect(late.slice(64).some((a) => a?.startsWith('dagger-1'))).toBe(true);
    const early = timeline(createRig(), [0, 10, 24, 50], 70);
    expect(early.slice(64).filter((a) => a !== null)).toEqual([]);
  });

  it('hits each target once per swing for 12 + 12 + 20', () => {
    const rig = alerted(withGuard());
    timeline(rig, [0, 12, 30], 90);
    expect(rig.of('hit').map((h) => h.damage)).toEqual([12, 12, 20]);
    expect(rig.actor().hp).toBe(16);
  });

  it('lunges 0.6 m on the third hit', () => {
    const rig = createRig();
    timeline(rig, [0, 12, 30], 90);
    expect(rig.player.pos.z - PLAYER_START.z).toBeCloseTo(0.6, 5);
  });

  it('freezes both bodies on contact', () => {
    const rig = alerted(withGuard());
    rig.press('attack', 7);
    expect(rig.player.hitstopMs).toBe(60);
    expect(rig.actor().hitstopMs).toBe(60);
    const elapsed = rig.player.action?.elapsedMs;
    rig.run(3);
    expect(rig.player.action?.elapsedMs).toBe(elapsed);
    rig.run(1);
    expect(rig.player.action?.elapsedMs).toBeGreaterThan(elapsed as number);
  });

  it('is stopped by a high blocker but not by a low one', () => {
    for (const [height, hits] of [['high', 0], ['low', 1]] as const) {
      const rig = createRig({
        level: {
          spawns: [guardAhead(1.2)],
          blockers: [{ rect: { x: 9, z: 10.55, w: 2, d: 0.1 }, height }],
        },
      });
      rig.actor().pos = { x: 10, z: 11.2 };
      alerted(rig).press('attack', 12);
      expect(rig.of('hit'), height).toHaveLength(hits);
    }
  });
});

describe('front parry', () => {
  const swings = (rig: Rig) => {
    // Three separate swings, so only the parry counter carries over.
    for (let i = 0; i < 3; i++) rig.press('attack', 60);
    return { blocked: rig.of('blocked').length, hit: rig.of('hit').length };
  };
  const setup = (awareness: 'alerted' | 'unaware' | 'searching', band: 0 | 1 | 2, facing = Math.PI) => {
    const rig = withGuard();
    rig.actor().awareness = awareness;
    rig.actor().facing = facing;
    // Only the guard's ground is lit; the player stays dark unless the test says otherwise.
    rig.light(band, { x: 0, z: 10.5, w: 30, d: 5 });
    return rig;
  };

  it('turns the first two blades of an alerted guard in the light', () => {
    expect(swings(setup('alerted', 2))).toEqual({ blocked: 2, hit: 1 });
  });

  it('cannot parry in darkness or twilight, from behind, or when not alerted', () => {
    expect(swings(setup('alerted', 0)).blocked).toBe(0);
    expect(swings(setup('alerted', 1)).blocked).toBe(0);
    expect(swings(setup('alerted', 2, 0)).blocked).toBe(0);
    const calm = setup('unaware', 2);
    calm.light(2);
    expect(swings(calm).blocked).toBe(0);
  });
});

describe('takedown', () => {
  const attempt = (awareness: Rig['world']['actors'][number]['awareness'], playerBand: 0 | 2, behind: boolean) => {
    const rig = withGuard();
    rig.light(playerBand);
    rig.actor().awareness = awareness;
    rig.actor().facing = behind ? 0 : Math.PI;
    rig.press('attack', 40);
    return rig.of('takedown').length === 1;
  };

  it('needs an unaware back, or darkness against anyone not alerted', () => {
    expect(attempt('unaware', 2, true)).toBe(true);
    expect(attempt('uneasy', 2, true)).toBe(true);
    expect(attempt('unaware', 2, false)).toBe(false);
    expect(attempt('searching', 2, true)).toBe(false);
    expect(attempt('unaware', 0, false)).toBe(true);
    expect(attempt('searching', 0, false)).toBe(true);
    expect(attempt('startled', 0, false)).toBe(true);
    expect(attempt('alerted', 0, true)).toBe(false);
  });

  it('seats the victim, kills it and locks the attacker for 170 ms plus the hitstop', () => {
    const rig = withGuard(1.6);
    rig.press('attack');
    const victim = rig.actor();
    expect(victim.alive).toBe(false);
    expect(victim.action?.id).toBe('takedown-victim');
    expect(victim.pos.z - rig.player.pos.z).toBeCloseTo(0.8, 5);
    expect(victim.facing).toBeCloseTo(0);
    rig.run(ticks(130));
    expect(rig.player.hitstopMs).toBe(140);
    // Still locked through contact: a step cannot leave yet.
    rig.press('dash');
    expect(rig.player.action?.id).toBe('takedown');
    expect(rig.of('death')).toHaveLength(1);
  });

  it('never takes down a boss', () => {
    const rig = createRig({ level: { spawns: [guardAhead(1, 'boss', 'kandilci')] } });
    rig.press('attack', 20);
    expect(rig.of('takedown')).toHaveLength(0);
    expect(rig.actor().alive).toBe(true);
  });
});

describe('enemy attacks', () => {
  const strike = () => {
    const rig = alerted(withGuard(1.2));
    rig.actor().intent.attack = 'guard-strike';
    return rig;
  };

  it('lands after its windup for 25', () => {
    const rig = strike();
    rig.run(ticks(420));
    expect(rig.player.hp).toBe(100);
    rig.run(1);
    expect(rig.player.hp).toBe(75);
    expect(rig.player.action?.id).toBe('hurt');
  });

  it('respects its own cooldown', () => {
    const rig = strike();
    for (let t = 0; t < 100; t++) {
      rig.actor().intent.attack = 'guard-strike';
      rig.step();
    }
    expect(rig.of('attack:started')).toHaveLength(1);
  });

  it('is interrupted by a dagger hit and leaves a dead body alone', () => {
    const rig = strike();
    rig.press('attack', 40);
    expect(rig.player.hp).toBe(100);
    expect(rig.of('hit')[0]?.sourceId).toBe(rig.player.id);
  });

  it('cannot hurt through a shadow step', () => {
    const rig = strike();
    rig.run(ticks(380));
    rig.press('dash', 30, { move: { x: 0.01, z: 0 } });
    expect(rig.player.hp).toBe(100);
  });

  it('reports the killer when the player falls', () => {
    const rig = strike();
    rig.player.hp = 20;
    rig.run(40);
    expect(rig.player.alive).toBe(false);
    expect(rig.of('player:died')[0]).toMatchObject({ byId: rig.actor().id, attackId: 'guard-strike' });
  });
});

describe('startle window (with perception and AI)', () => {
  const run = (strike: boolean) => {
    const level = fixtureLevel({
      spawns: [guardAhead(1.2, 'g1', 'bekci')],
      lamps: [{ id: 'l1', type: 'street-lamp', pos: { x: 10, z: 10.6 } }],
    });
    const sim = createSimulation({ level, seed: 1, profile: createProfile(), content });
    const world = sim.view as SimWorld;
    const guard = world.actors[0]!;
    const senses = guard.state.get(sensesKey);
    // One tick first, so the lamp has put the player in the light.
    sim.step(emptyCommand());
    sim.drainEvents();
    guard.awareness = 'startled';
    senses.startles = 1;
    senses.startleMs = content.balance.perception.startleMs;
    const events: SimEvent[] = [];
    for (let t = 0; t < 90; t++) {
      sim.step({ ...emptyCommand(), aim: guard.pos, attack: strike && t === 0 });
      events.push(...sim.drainEvents());
    }
    return events;
  };

  it('a hit while startled cancels the shout', () => {
    expect(run(false).some((e) => e.type === 'alarm:shout')).toBe(true);
    const struck = run(true);
    expect(struck.some((e) => e.type === 'hit')).toBe(true);
    expect(struck.some((e) => e.type === 'alarm:shout')).toBe(false);
  });
});
