import { describe, expect, it } from 'vitest';
import { distance, type Vec2 } from '../src/core/math';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand } from '../src/sim';
import { brainKey, earsKey } from '../src/sim/bosses/state';
import type { LevelDef } from '../src/sim/contracts/level';
import type { SimWorld } from '../src/sim/contracts/world';
import { createSoundSystem } from '../src/sim/sound';
import { canhane } from './helpers/arenas';
import { createRig, ticks, type Rig } from './helpers/rig';

const c = content.balance.late.canci;

interface Setup {
  at?: Vec2;
  boss?: Vec2;
  level?: Partial<LevelDef>;
  seed?: number;
}

/** The bell room without its hammer, unless a test hangs one. */
function fight({ at = { x: 11, z: 16 }, boss = { x: 11, z: 9 }, level = {}, seed = 1 }: Setup = {}) {
  return createRig({
    seed,
    extra: [createSoundSystem()],
    level: {
      size: canhane.size,
      bells: canhane.bells,
      playerStart: { pos: at, facing: Math.PI },
      spawns: [{ id: 'boss', def: 'canci', pos: boss, facing: 0 }],
      ...level,
    },
  });
}

const boss = (rig: Rig) => rig.actor();
const attacks = (rig: Rig) => rig.of('attack:started').filter((e) => e.actorId === boss(rig).id).map((e) => e.attackId);
const heard = (rig: Rig) => boss(rig).awareness === 'alerted';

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

/** Orders one attack of a boss that has not found the player, and lets it play out. */
function order(rig: Rig, attackId: string, n: number, move: Vec2 = { x: 0, z: 0 }): void {
  boss(rig).intent.attack = attackId;
  rig.run(n, { move });
}

function toPhase(rig: Rig, phase: number): void {
  // Setting the scene must not kill the thief.
  rig.player.hp = 1e6;
  for (let i = 0; i < 40 && boss(rig).phase < phase; i++) {
    hit(rig, 999);
    rig.step();
  }
  expect(boss(rig).phase).toBe(phase);
  rig.run(120);
  Object.assign(rig.player, { hp: rig.player.maxHp });
  rig.events.length = 0;
}

/** Forgets the player, so only the ordered attack happens. */
function calm(rig: Rig): void {
  rig.player.hp = 1e6;
  const forget = () => {
    Object.assign(boss(rig).state.get(brainKey), { engaged: false, hits: 0, lost: false });
    Object.assign(boss(rig).state.get(earsKey), { heard: null, hitsSeen: 0 });
    boss(rig).awareness = 'unaware';
  };
  // Long enough for a running attack to end and every cooldown to run out, forgetting all the while.
  for (let i = 0; i < ticks(13_000); i++) {
    forget();
    rig.step();
  }
  Object.assign(rig.player, { hp: rig.player.maxHp });
  rig.events.length = 0;
}

describe('blind', () => {
  it('does not find a player who stands or creeps in plain light in front of it', () => {
    const rig = fight({ at: { x: 11, z: 12 } });
    rig.light(2);
    rig.run(300);
    rig.run(200, { move: { x: 1, z: 0 }, sneak: true });
    expect(heard(rig)).toBe(false);
    expect(attacks(rig)).toEqual([]);
  });

  it('finds a creeping player only within 1.6 m', () => {
    const rig = fight({ at: { x: 11, z: 10.9 } });
    rig.step({ move: { x: 1, z: 0 }, sneak: true });
    rig.run(3);
    expect(heard(rig)).toBe(false);
    rig.player.pos = { x: 11, z: 10.4 };
    rig.run(3, { move: { x: 1, z: 0 }, sneak: true });
    expect(heard(rig)).toBe(true);
  });

  it('hears running from 9 m and follows the last sound, not the player', () => {
    const rig = fight({ at: { x: 11, z: 17 } });
    rig.run(60, { move: { x: 1, z: 0 } });
    expect(heard(rig)).toBe(true);
    const trace = { ...boss(rig).lastKnown! };
    rig.run(30, { move: { x: 1, z: 0 }, sneak: true });
    expect(boss(rig).lastKnown).toEqual(trace);
    expect(distance(trace, rig.player.pos)).toBeGreaterThan(0.5);
  });

  it('is lured by an arrow that lands elsewhere', () => {
    const rig = fight({ at: { x: 3, z: 16 }, boss: { x: 11, z: 9 } });
    rig.world.makeNoise({ x: 18, z: 12 }, 6, rig.player.id, 'arrow');
    rig.run(2);
    expect(boss(rig).lastKnown).toEqual({ x: 18, z: 12 });
    const before = distance(boss(rig).pos, { x: 18, z: 12 });
    rig.run(400);
    expect(distance(boss(rig).pos, { x: 18, z: 12 })).toBeLessThan(before - 2);
  });

  it('does not hear what the hammer covers', () => {
    const rig = fight({
      at: { x: 9, z: 13 },
      level: { hammers: [{ id: 'h', pos: { x: 11, z: 11 }, periodMs: 1000, windowMs: 1000, radius: 8 }] },
    });
    rig.run(ticks(1000) + 2);
    rig.events.length = 0;
    for (let i = 0; i < 4; i++) rig.run(30, { move: { x: i % 2 ? -1 : 1, z: 0 } });
    expect(heard(rig)).toBe(false);
  });
});

describe('armour and bells', () => {
  it('takes a quarter damage in darkness as in light', () => {
    const rig = fight();
    expect(hit(rig, 20)).toBe(5);
    rig.light(2);
    expect(hit(rig, 20)).toBe(5);
  });

  /** Rings the south bell with the dagger and waits for the mallet to fall on it. */
  function bait(rig: Rig): void {
    rig.press('attack', 20, { aim: { x: 11, z: 14 } });
    expect(rig.of('bell:rung')).toHaveLength(1);
    for (let i = 0; i < 400 && rig.of('bell:cracked').length === 0; i++) rig.step({ aim: { x: 11, z: 14 } });
  }

  const atBell = () => fight({ at: { x: 11, z: 15.2 }, boss: { x: 11, z: 8 } });

  it('rushes a ringing bell, cracks it and is dazed for four seconds', () => {
    const rig = atBell();
    bait(rig);
    expect(attacks(rig)).toContain('canci-strike');
    expect(rig.of('bell:cracked')).toMatchObject([{ bellId: 'guney', ms: c.bellCrackMs }]);
    expect(distance(boss(rig).pos, { x: 11, z: 14 })).toBeLessThan(c.bellReachM + 0.6);
    rig.step();
    expect(boss(rig).action?.id).toBe('stagger');
    expect(rig.player.hp).toBe(rig.player.maxHp);

    // The first dagger bites double, the rest land in full.
    expect(hit(rig, 12)).toBe(24);
    expect(hit(rig, 12)).toBe(12);
    rig.run(ticks(c.windowMs) - 30);
    expect(boss(rig).action?.id).toBe('stagger');
    rig.run(40);
    expect(hit(rig, 12)).toBe(3);
  });

  it('gives half a second more with the fine work card', () => {
    const rig = atBell();
    rig.player.stats.traits.push('ince-is');
    bait(rig);
    rig.run(ticks(c.windowMs) + 10);
    expect(hit(rig, 12)).toBe(24);
  });

  it('leaves the double dagger unspent only inside the window', () => {
    const rig = atBell();
    bait(rig);
    rig.run(ticks(c.windowMs) + 20);
    expect(hit(rig, 12)).toBe(3);
  });

  it('is baited by an arrow too, and ignores a cracked bell', () => {
    const rig = fight({ at: { x: 2, z: 6 }, boss: { x: 11, z: 6 } });
    rig.player.embers = 2;
    rig.run(70, { shoot: true, aim: { x: 5, z: 6 } });
    for (let i = 0; i < 400 && rig.of('bell:cracked').length === 0; i++) rig.step({ aim: { x: 5, z: 6 } });
    expect(rig.of('bell:cracked')).toMatchObject([{ bellId: 'bati' }]);
    rig.run(ticks(c.windowMs) + 30);
    rig.events.length = 0;
    rig.run(70, { shoot: true, aim: { x: 5, z: 6 } });
    rig.run(60, { aim: { x: 5, z: 6 } });
    expect(rig.of('bell:dull')).toHaveLength(1);
    expect(attacks(rig)).not.toContain('canci-strike');
  });
});

describe('each blow has its answer', () => {
  const inReach = () => fight({ at: { x: 11, z: 14 }, boss: { x: 11, z: 9 } });

  it('wave: a step through it, not away from it', () => {
    const stand = inReach();
    order(stand, 'canci-wave', ticks(2500));
    expect(stand.player.hp).toBe(100 - c.lightDamage);
    expect(stand.of('wave:started')).toHaveLength(1);

    const dash = inReach();
    order(dash, 'canci-wave', ticks(700 + 450));
    dash.press('dash', ticks(1500), { move: { x: 0, z: -1 } });
    // The ring alone: he may well start the next blow before the walk is over.
    expect(dash.of('hit').filter((e) => e.attackId === 'canci-wave')).toHaveLength(0);
  });

  it('listen: hold still', () => {
    const still = inReach();
    order(still, 'canci-listen', ticks(2200));
    expect(still.player.hp).toBe(100);

    const late = inReach();
    order(late, 'canci-listen', ticks(c.listenGraceMs) - 4, { x: 1, z: 0 });
    late.run(ticks(2000));
    expect(late.player.hp).toBe(100);

    const creep = inReach();
    order(creep, 'canci-listen', ticks(900));
    creep.run(10, { move: { x: 1, z: 0 }, sneak: true });
    creep.run(ticks(1200));
    expect(creep.player.hp).toBe(100 - c.heavyDamage);
    expect(creep.of('listen:struck')).toHaveLength(1);
  });

  it('listen: moving under the hammer goes unheard', () => {
    const rig = fight({
      at: { x: 11, z: 14 },
      level: { hammers: [{ id: 'h', pos: { x: 11, z: 14 }, periodMs: 700, windowMs: 700, radius: 8 }] },
    });
    rig.run(ticks(700) + 2);
    order(rig, 'canci-listen', ticks(2200), { x: 1, z: 0 });
    expect(rig.player.hp).toBe(100);
  });

  it('charge: leave the line to where it last heard you', () => {
    const run = (move: Vec2) => {
      const rig = fight({ at: { x: 11, z: 15 }, boss: { x: 11, z: 9 } });
      boss(rig).lastKnown = { ...rig.player.pos };
      boss(rig).intent.attack = 'canci-charge';
      rig.run(ticks(250));
      rig.run(ticks(1600), { move });
      return rig;
    };
    const stood = run({ x: 0, z: 0 });
    expect(stood.player.hp).toBe(100 - c.lightDamage);
    const aside = run({ x: 1, z: 0 });
    expect(aside.player.hp).toBe(100);
    expect(distance(boss(aside).pos, { x: 11, z: 15 })).toBeLessThan(0.8);
  });

  it('sweep and slam reach exactly their ground shapes', () => {
    for (const [attackId, z, hurt] of [
      ['canci-sweep', 11.9, c.lightDamage],
      ['canci-sweep', 13, 0],
      ['canci-slam', 12.8, c.heavyDamage],
      ['canci-slam', 13.6, 0],
    ] as const) {
      const rig = fight({ at: { x: 11, z }, boss: { x: 11, z: 9 } });
      boss(rig).lastKnown = { ...rig.player.pos };
      order(rig, attackId, ticks(2200));
      expect(100 - rig.player.hp, `${attackId} at ${z}`).toBe(hurt);
    }
  });
});

describe('phases', () => {
  const hammer = { id: 'h', pos: { x: 11, z: 9 }, periodMs: 3000, windowMs: 1000, radius: 7 };
  const withHammer = () => fight({ level: { hammers: [hammer] } });

  it('cannot be skipped by a burst', () => {
    const rig = fight();
    rig.step();
    for (let i = 0; i < 10; i++) hit(rig, 999);
    expect(boss(rig).hp).toBeCloseTo(c.phaseThresholds[0] * c.hp);
    rig.step();
    expect(boss(rig).phase).toBe(1);
  });

  it('quickens the hammer and doubles the wave from the second act', () => {
    const rig = withHammer();
    toPhase(rig, 1);
    expect(rig.world.hammers[0]!.periodMs).toBeCloseTo(hammer.periodMs * c.hammerPeriodScale);
    calm(rig);
    rig.player.pos = { x: 11, z: 16 };
    boss(rig).pos = { x: 11, z: 9 };
    order(rig, 'canci-wave', ticks(3000));
    expect(rig.of('wave:started')).toHaveLength(2);
    expect(rig.player.hp).toBe(100 - 2 * c.lightDamage);
  });

  it('breaks the hammer in the last act, tolls its bells and is deaf for a second', () => {
    const rig = withHammer();
    toPhase(rig, 2);
    expect(rig.world.hammers[0]!.broken).toBe(true);
    for (let i = 0; i < ticks(c.tollEveryMs * 2) && rig.of('bell:toll').length === 0; i++) rig.step();
    expect(rig.of('bell:toll')).toHaveLength(1);
    boss(rig).pos = { x: 11, z: 9 };
    rig.player.pos = { x: 11, z: 12 };
    rig.run(2);
    const trace = boss(rig).lastKnown && { ...boss(rig).lastKnown! };
    rig.run(ticks(c.deafMs) - 6, { move: { x: 1, z: 0 } });
    expect(boss(rig).lastKnown).toEqual(trace);
    expect(rig.of('boss:mechanic').some((e) => e.mechanicId === 'self-toll' && e.stage === 'start')).toBe(true);
    rig.run(20);
    expect(rig.of('boss:mechanic').some((e) => e.mechanicId === 'self-toll' && e.stage === 'end')).toBe(true);
  });
});

describe('never a dead end', () => {
  it('can be beaten with no embers after every bell was cracked', () => {
    const rig = fight({ at: { x: 11, z: 15.2 }, boss: { x: 11, z: 8 } });
    rig.step();
    for (const bell of rig.world.bells) rig.world.emit('request:bell-crack', { bellId: bell.id, ms: c.bellCrackMs });
    expect(rig.player.embers).toBe(0);
    // Even cracked, its armour lets a blade through.
    expect(hit(rig, 12)).toBeGreaterThan(0);
    calm(rig);
    rig.run(ticks(c.bellCrackMs));
    expect(rig.world.bells.every((bell) => bell.crackedMs === 0)).toBe(true);
    boss(rig).pos = { x: 11, z: 8 };
    rig.player.pos = { x: 11, z: 15.2 };
    rig.events.length = 0;
    rig.press('attack', 20, { aim: { x: 11, z: 14 } });
    for (let i = 0; i < 400 && rig.of('bell:cracked').length === 0; i++) rig.step({ aim: { x: 11, z: 14 } });
    expect(rig.of('bell:cracked')).toHaveLength(1);
    for (let i = 0; i < 200 && boss(rig).alive; i++) {
      hit(rig, 999);
      rig.step();
    }
    expect(boss(rig).alive).toBe(false);
  });

  it('keeps fighting a silent player by stopping to listen', () => {
    const rig = fight({ at: { x: 11, z: 16 } });
    rig.run(30, { move: { x: 1, z: 0 } });
    rig.run(ticks(c.forgetMs + c.listenEveryMs * 2));
    expect(attacks(rig).filter((id) => id === 'canci-listen').length).toBeGreaterThanOrEqual(2);
    expect(boss(rig).state.get(brainKey).lost).toBe(true);
  });
});

describe('determinism (whole simulation)', () => {
  const play = (seed: number) => {
    const sim = createSimulation({ level: canhane, seed, profile: createProfile(), content });
    const world = sim.view as SimWorld;
    Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
    const seen: string[] = [];
    for (let t = 0; t < 2400; t++) {
      sim.step({
        ...emptyCommand(),
        aim: world.actors[0]!.pos,
        move: { x: Math.sin(t / 90), z: Math.cos(t / 120) },
        sneak: t % 500 > 300,
        attack: t % 25 === 0,
        dash: t % 170 === 0,
      });
      for (const e of sim.drainEvents()) if (e.type === 'attack:started') seen.push(e.attackId);
    }
    return { hash: sim.stateHash(), seen };
  };

  it('gives the same fight for the same seed and commands', () => {
    const first = play(7);
    expect(first.seen.some((id) => id.startsWith('canci'))).toBe(true);
    expect(play(7)).toEqual(first);
    expect(play(8).hash).not.toBe(first.hash);
  });
});
