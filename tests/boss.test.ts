import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand } from '../src/sim';
import { brainKey } from '../src/sim/bosses/state';
import { sensesKey } from '../src/sim/contracts/senses';
import type { SimWorld } from '../src/sim/contracts/world';
import { createRig, fixtureLevel, guardAhead, PLAYER_START, ticks, type Rig, type RigOptions } from './helpers/rig';

const b = content.balance.boss.kandilci;

/** Kandilci `dz` metres ahead of the player, not yet in the fight. */
const fight = (dz = 4, options: RigOptions = {}) =>
  createRig({ ...options, level: { spawns: [guardAhead(dz, 'boss', 'kandilci')], ...options.level } });

/** Stands in for perception: the boss knows where the player is. */
function watch(rig: Rig, n: number): void {
  for (let i = 0; i < n; i++) {
    const boss = rig.actor();
    boss.awareness = 'alerted';
    boss.state.get(sensesKey).sees = true;
    boss.lastKnown = { ...rig.player.pos };
    rig.step();
  }
}

function hit(rig: Rig, damage: number, attackId = 'dagger-1'): void {
  rig.world.emit('request:damage', {
    sourceId: rig.player.id,
    targetId: rig.actor().id,
    attackId,
    damage,
    hitstopMs: 0,
    kind: 'melee',
  });
}

function toPhase(rig: Rig, phase: number): void {
  while (rig.actor().phase < phase) {
    rig.step();
    hit(rig, 999);
    rig.step();
  }
  rig.events.length = 0;
}

/** Takes the boss out of the fight again, so only the ordered attack happens. */
function calm(rig: Rig): void {
  const boss = rig.actor();
  boss.awareness = 'unaware';
  Object.assign(boss.state.get(brainKey), { engaged: false, hits: 0 });
  rig.run(400);
  Object.assign(rig.player, { hp: rig.player.maxHp });
  rig.events.length = 0;
}

/** Makes the boss do one attack and runs until it is over. */
function order(rig: Rig, attackId: string, n: number): void {
  rig.actor().intent.attack = attackId;
  rig.run(n);
}

/**
 * Every ember the arena can hand out in a five minute fight: a full lantern with both capacity cards,
 * each brazier flame and relight, every thrown lantern at its fastest rate and a full stack of death
 * shadows. Counted as if every bolt landed in the dark, which the burning boss never allows.
 */
function embersInFiveMinutes(): number {
  const { lantern, progression } = content.balance;
  const flames = content.levels.get('yaghane').lamps.reduce((sum, entry) => {
    const lamp = content.lamps.get(entry.type);
    return sum + (1 + lamp.wicks) * (lamp.embers ?? lantern.emberPerLamp);
  }, 0);
  const throwing = content.attacks.get('kandilci-lantern');
  const cycleMs = throwing.windupMs + throwing.activeMs + throwing.recoverMs + throwing.cooldownMs;
  const lanterns = Math.floor(300_000 / cycleMs) + 1;
  const shadows = progression.echo.maxStacked * progression.echo.embers;
  return lantern.emberCap + 2 + flames + lanterns + shadows;
}

describe('arrows', () => {
  it('can never finish the boss on their own', () => {
    const best = content.balance.arrow.maxDamage * (content.bosses.get('kandilci').projectileDamageMultiplier ?? 1);
    expect(embersInFiveMinutes() * best).toBeLessThan(b.hp);
  });

  it('are weakened against it', () => {
    const rig = fight();
    rig.player.embers = 1;
    rig.run(60, { shoot: true });
    rig.run(30);
    expect(rig.of('hit')[0]?.damage).toBeCloseTo(7.2);
  });
});

describe('health', () => {
  it('takes a tenth of the damage in light', () => {
    const rig = fight(1.5);
    rig.light(2);
    hit(rig, 20);
    expect(rig.actor().hp).toBeCloseTo(b.hp - 20 * b.litDamageMultiplier);
  });

  it('is locked at each threshold, so no burst skips a phase', () => {
    const rig = fight();
    rig.step();
    hit(rig, 999);
    hit(rig, 999);
    expect(rig.actor().hp).toBeCloseTo(b.hp * b.phaseThresholds[0]!);
    rig.step();
    expect(rig.actor().phase).toBe(1);
    hit(rig, 999);
    expect(rig.actor().hp).toBeCloseTo(b.hp * b.phaseThresholds[1]!);
    rig.step();
    expect(rig.actor().phase).toBe(2);
    hit(rig, 999);
    expect(rig.actor().alive).toBe(false);
    expect(rig.of('boss:phase').map((e) => e.phase)).toEqual([1, 2]);
  });
});

describe('attack selection', () => {
  it('reads the distance, respects cooldowns and never picks the same attack three times', () => {
    for (const [seed, dz] of [[1, 2], [2, 2], [3, 5], [4, 9]] as const) {
      const rig = fight(dz, { seed });
      Object.assign(rig.player, { hp: 1e9, maxHp: 1e9 });
      watch(rig, 3600);
      const list = content.bosses.get('kandilci').phases[0]!.attacks;
      const chosen = rig.of('attack:started').map((e) => e.attackId).filter((id) => list.includes(id));
      expect(chosen.length).toBeGreaterThan(10);
      expect(new Set(chosen).size).toBeGreaterThan(1);
      chosen.forEach((id, i) => expect(chosen[i + 1] === id && chosen[i + 2] === id, `${seed}:${i}`).toBe(false));
    }
  });

  it('lands the second lash after the first', () => {
    const rig = fight(2);
    order(rig, 'kandilci-whip-lead', 150);
    expect(rig.of('attack:started').map((e) => e.attackId)).toEqual(['kandilci-whip-lead', 'kandilci-whip']);
    expect(rig.player.hp).toBe(100 - 2 * b.lightDamage);
  });

  it('matches the specified timings and damage', () => {
    const row = (id: string) => {
      const a = content.attacks.get(id);
      return [a.windupMs, a.activeMs, a.recoverMs, a.damage];
    };
    const { lightDamage: light, heavyDamage: heavy } = b;
    expect(row('kandilci-sweep')).toEqual([620, 90, 520, light]);
    expect(row('kandilci-thrust')).toEqual([520, 80, 600, light]);
    expect(row('kandilci-whip-lead')).toEqual([480, 80, 160, light]);
    expect(row('kandilci-whip')).toEqual([440, 80, 700, light]);
    expect(row('kandilci-oil')).toEqual([500, 60, 500, light]);
    expect(row('kandilci-lantern')).toEqual([560, 40, 540, light]);
    expect(row('kandilci-ember')).toEqual([950, 100, 900, heavy]);
    expect(row('kandilci-scan')).toEqual([800, 2600, 900, heavy]);
  });
});

describe('relighting', () => {
  const lamps = [
    { id: 'a', type: 'street-lamp', pos: { x: 12, z: 18 } },
    { id: 'c', type: 'street-lamp', pos: { x: 8, z: 18 } },
  ];
  const lit = (rig: Rig) => rig.world.lamps.filter((l) => l.lit).map((l) => l.id);

  it('walks to the longest dark lamp, heats for 1.5 s and waits 6 s between lamps', () => {
    const rig = fight(5, { level: { lamps } });
    rig.world.snuffLamp('c', rig.player.id);
    rig.step();
    rig.world.snuffLamp('a', rig.player.id);
    for (let t = 0; t < 600 && lit(rig).length === 0; t++) rig.step();
    expect(lit(rig)).toEqual(['c']);
    const first = rig.of('lamp:relit')[0]!.tick;
    rig.run(600);
    expect(lit(rig)).toEqual(['a', 'c']);
    expect(rig.of('lamp:relit')[1]!.tick - first).toBeGreaterThanOrEqual(ticks(b.relightMinIntervalMs + b.heatMs));
  });

  it('lights two at once from 66%', () => {
    const rig = fight(5, { level: { lamps } });
    toPhase(rig, 1);
    for (const lamp of lamps) rig.world.snuffLamp(lamp.id, rig.player.id);
    for (let t = 0; t < 600 && lit(rig).length === 0; t++) rig.step();
    expect(lit(rig)).toEqual(['a', 'c']);
  });
});

describe('losing the player', () => {
  it('swings blind after 2 s in the dark and can then be opened up', () => {
    const rig = fight(8);
    rig.actor().awareness = 'alerted';
    rig.actor().lastKnown = { x: PLAYER_START.x, z: 15 };
    const blind = () => rig.of('attack:started').filter((e) => e.attackId === 'kandilci-blind');
    rig.run(ticks(b.loseSightMs));
    expect(rig.of('boss:mechanic').filter((e) => e.mechanicId === 'lose-sight-flail' && e.stage === 'start')).toHaveLength(1);
    expect(blind()).toHaveLength(0);
    rig.run(240);
    expect(blind().length).toBeGreaterThan(0);

    hit(rig, 12);
    expect(rig.actor().hp).toBe(b.hp - 24);
    rig.step();
    expect(rig.of('armor:broken')).toHaveLength(1);
    // Five seconds in which even light does not armour it.
    rig.light(2);
    hit(rig, 12);
    expect(rig.actor().hp).toBe(b.hp - 36);
    rig.run(ticks(b.armorBreakMs) + 1);
    rig.light(2);
    hit(rig, 12);
    expect(rig.actor().hp).toBeCloseTo(b.hp - 36 - 12 * b.litDamageMultiplier);
  });
});

describe('hazards', () => {
  it('lays oil where it last saw you, which catches 900 ms later and burns 4 s', () => {
    for (const [stay, hp] of [[true, 100 - b.lightDamage], [false, 100]] as const) {
      const rig = fight(6);
      toPhase(rig, 1);
      calm(rig);
      rig.actor().pos = { x: 10, z: 16 };
      rig.actor().lastKnown = { ...PLAYER_START };
      order(rig, 'kandilci-oil', ticks(500) + 2);
      expect(rig.of('hazard:placed')[0]).toMatchObject({ pos: PLAYER_START, radius: 1.8 });
      if (!stay) rig.player.pos = { x: 20, z: 10 };
      rig.run(ticks(900));
      expect(rig.of('hazard:ignited')).toHaveLength(1);
      expect(rig.world.lightPools[0]).toMatchObject({ source: 'effect', totalMs: 4000 });
      expect(rig.player.hp).toBe(hp);
    }
  });

  it('throws a lantern whose light can be taken', () => {
    const rig = fight(6);
    rig.actor().lastKnown = { ...PLAYER_START };
    order(rig, 'kandilci-lantern', 90);
    expect(rig.player.hp).toBe(100 - b.lightDamage);
    const pool = rig.world.lightPools[0]!;
    expect(pool.source).toBe('handlamp');
    expect(pool.pos.z).toBeCloseTo(PLAYER_START.z, 1);
    rig.run(3, { absorb: true, aim: pool.pos });
    rig.step({ aim: pool.pos });
    expect(rig.player.embers).toBe(1);
    expect(rig.world.lightPools).toHaveLength(0);
  });

  it('sweeps a beam that cover stops and that hits once', () => {
    const sweep = (cover: boolean) => {
      const blockers = cover ? [{ rect: { x: 9, z: 11.5, w: 2, d: 1 }, height: 'high' as const }] : [];
      const rig = fight(5, { level: { blockers } });
      toPhase(rig, 2);
      calm(rig);
      rig.actor().pos = { x: 10, z: 15 };
      rig.actor().lastKnown = { ...PLAYER_START };
      order(rig, 'kandilci-scan', ticks(4300));
      expect(rig.of('attack:started').map((e) => e.attackId)).toEqual(['kandilci-scan']);
      return rig.player.hp;
    };
    expect(sweep(false)).toBe(100 - b.heavyDamage);
    expect(sweep(true)).toBe(100);
  });
});

describe('self ignition', () => {
  it('burns as the last lamp, staggers after three hits, goes dark for 5 s when absorbed', () => {
    const rig = fight(2, { level: { lamps: [{ id: 'a', type: 'street-lamp', pos: { x: 20, z: 20 } }] } });
    toPhase(rig, 2);
    const boss = rig.actor();
    expect(boss.burning).toBe(true);
    expect(rig.world.lamps[0]!.lit).toBe(false);
    expect(rig.world.lightPools).toHaveLength(1);
    rig.run(200);
    expect(rig.world.lightPools).toHaveLength(1);

    for (let i = 0; i < 2; i++) hit(rig, 1);
    rig.step();
    expect(boss.absorbable).toBe(false);
    hit(rig, 1);
    rig.run(2);
    expect(boss.absorbable).toBe(true);
    expect(boss.action?.id).toBe('stagger');

    rig.run(3, { absorb: true, aim: boss.pos });
    expect(rig.world.absorbPreview).toMatchObject({ kind: 'actor', inRange: true });
    rig.step({ aim: boss.pos });
    rig.step();
    expect(boss).toMatchObject({ burning: false, absorbable: false });
    expect(rig.world.lightPools).toHaveLength(0);
    expect(rig.player.embers).toBe(1);
    rig.run(ticks(b.selfIgniteWindowMs) - 10);
    expect(boss.burning).toBe(false);
    rig.run(20);
    expect(boss.burning).toBe(true);

    hit(rig, 999);
    expect(boss.alive).toBe(false);
    rig.step();
    expect(rig.world.lightPools).toHaveLength(0);
  });
});

describe('determinism (whole simulation)', () => {
  const level = fixtureLevel({
    spawns: [guardAhead(5, 'boss', 'kandilci'), { id: 'g', def: 'bekci', pos: { x: 16, z: 16 }, facing: 0 }],
    lamps: [
      { id: 'a', type: 'street-lamp', pos: { x: 11, z: 11 } },
      { id: 'c', type: 'street-lamp', pos: { x: 14, z: 15 } },
    ],
  });
  const play = (seed: number) => {
    const sim = createSimulation({ level, seed, profile: createProfile(), content });
    const world = sim.view as SimWorld;
    Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
    const attacks: string[] = [];
    for (let t = 0; t < 1800; t++) {
      sim.step({
        ...emptyCommand(),
        aim: world.actors[0]!.pos,
        move: { x: Math.sin(t / 90), z: Math.cos(t / 90) },
        attack: t % 25 === 0,
        dash: t % 170 === 0,
        absorb: t % 300 < 20,
        shoot: t % 400 > 100 && t % 400 < 170,
      });
      for (const e of sim.drainEvents()) if (e.type === 'attack:started') attacks.push(e.attackId);
    }
    return { hash: sim.stateHash(), attacks };
  };

  it('gives the same fight for the same seed and commands', () => {
    const first = play(7);
    expect(first.attacks.some((id) => id.startsWith('kandilci'))).toBe(true);
    expect(play(7)).toEqual(first);
    expect(play(8).hash).not.toBe(first.hash);
  });
});
