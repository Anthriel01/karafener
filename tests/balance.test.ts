import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand, PLAYER_ID, type PlayerCommand } from '../src/sim';
import type { SimWorld } from '../src/sim/contracts/world';
import { createRig, guardAhead } from './helpers/rig';
import { EAST, guardAt, level as aiLevel, setup as aiSetup, SOUTH, WEST } from './aiFixtures';
import { career, exploit } from '../tools/sim/career';
import canci from '../tools/sim/minds/canci';
import hayali from '../tools/sim/minds/hayali';
import kandilci from '../tools/sim/minds/kandilci';
import { summarise } from '../tools/sim/stats';

/** One part-drawn shot straight ahead, then long enough for it to arrive. */
function shootAhead(rig: ReturnType<typeof createRig>): void {
  rig.player.embers = 1;
  rig.run(20, { shoot: true });
  rig.run(30);
}

describe('a bolt that hits a body is spent', () => {
  for (const def of ['dummy', 'kandilci']) {
    it(`lights ${def} but cannot be swallowed back`, () => {
      const rig = createRig({ level: { spawns: [guardAhead(4, 'b', def)] } });
      shootAhead(rig);
      expect(rig.of('arrow:landed')[0]?.hitId).toBe(rig.actor().id);
      expect(rig.world.lightPools).toHaveLength(1);
      const pool = rig.world.lightPools[0]!;
      rig.run(3, { absorb: true, aim: pool.pos });
      rig.step({ aim: pool.pos });
      expect(rig.player.embers).toBe(0);
      expect(rig.world.lightPools).toHaveLength(1);
    });
  }

  it('cannot be looped into a kill from one ember', () => {
    const yaghane = content.levels.get('yaghane');
    const sim = createSimulation({
      level: { ...yaghane, lamps: [], blockers: [] },
      seed: 1,
      profile: createProfile(),
      content,
    });
    const world = sim.view as SimWorld;
    const boss = world.actors[0]!;
    world.player.embers = 1;
    const hold = (ticks: number, patch: Partial<PlayerCommand>) => {
      for (let t = 0; t < ticks; t++) {
        boss.pos = { x: 10, z: 9 };
        sim.step({ ...emptyCommand(), aim: boss.pos, ...patch });
        sim.drainEvents();
      }
    };
    for (let shot = 0; shot < 60 && boss.alive; shot++) {
      world.player.pos = { x: 10, z: 14 };
      world.player.hp = world.player.maxHp;
      hold(62, { shoot: true });
      hold(25, {});
      hold(2, { absorb: true });
      hold(1, {});
    }
    expect(boss.alive).toBe(true);
    expect(boss.hp).toBeGreaterThan(boss.maxHp * 0.9);
  });
});

describe('impacts on the face of high cover', () => {
  it('still sound in the open air they came from', () => {
    const sim = aiSetup(
      aiLevel({
        playerStart: { pos: { x: 4, z: 10 }, facing: EAST },
        blockers: [{ rect: { x: 10, z: 4, w: 1, d: 12 }, height: 'high' }],
        spawns: [guardAt('g', 5.5, 11.5, WEST)],
      }),
    );
    sim.world.player.embers = 1;
    sim.run(1.05, { shoot: true, aim: { x: 12, z: 10 } });
    sim.run(0.6, { shoot: false, aim: { x: 12, z: 10 } });
    expect(sim.world.actors[0]!.suspicion).toBeGreaterThan(0);
  });

  it('still splash whoever stands in front of it', () => {
    const rig = createRig({
      level: {
        blockers: [{ rect: { x: 10, z: 14, w: 2, d: 2 }, height: 'high' }],
        spawns: [{ id: 'usta', def: 'kandilci', pos: { x: 11, z: 8 }, facing: 0 }],
      },
    });
    rig.player.pos = { x: 11, z: 13.5 };
    rig.actor().lastKnown = { x: 11, z: 15 };
    rig.actor().intent.attack = 'kandilci-lantern';
    rig.run(120);
    expect(rig.player.hp).toBeLessThan(100);
  });
});

describe('Kandilci losing the player', () => {
  const inTheDark = () => {
    const sim = aiSetup(
      aiLevel({
        playerStart: { pos: { x: 10, z: 10 }, facing: SOUTH },
        spawns: [guardAt('usta', 10, 11.6, Math.PI, 'kandilci')],
      }),
    );
    const boss = sim.world.actors[0]!;
    boss.awareness = 'alerted';
    boss.lastKnown = { x: 10, z: 10 };
    const step = (ticks: number, attackEvery = 0) => {
      for (let t = 0; t < ticks; t++) {
        boss.pos = { x: 10, z: 11.6 };
        sim.world.player.pos = { x: 10, z: 10 };
        sim.world.player.hp = sim.world.player.maxHp;
        sim.step({ attack: attackEvery > 0 && t % attackEvery === 0, aim: boss.pos });
      }
    };
    return { sim, step };
  };

  it('does not happen while it is being stabbed', () => {
    const { sim, step } = inTheDark();
    step(420, 45);
    expect(sim.of('hit').length).toBeGreaterThan(3);
    expect(sim.of('armor:broken')).toHaveLength(0);
  });

  it('ends with the first dagger, after which its own moves come back', () => {
    const { sim, step } = inTheDark();
    step(150);
    const before = sim.of('attack:started').length;
    step(400, 45);
    expect(sim.of('armor:broken')).toHaveLength(1);
    const after = sim.of('attack:started').slice(before).map((e) => e.attackId);
    expect(after.some((id) => id.startsWith('kandilci') && id !== 'kandilci-blind')).toBe(true);
  });
});

describe('Kandilci bookkeeping', () => {
  it('does not announce losing a player it never met', () => {
    const sim = createSimulation({ level: content.levels.get('yaghane'), seed: 1, profile: createProfile(), content });
    sim.step(emptyCommand());
    const starts = sim
      .drainEvents()
      .filter((e) => e.type === 'boss:mechanic' && e.mechanicId === 'lose-sight-flail' && e.stage === 'start');
    expect(starts).toHaveLength(0);
  });

  it('turns towards a new goal at once', () => {
    const sim = aiSetup(content.levels.get('yaghane'));
    const boss = sim.world.actors[0]!;
    boss.awareness = 'alerted';
    boss.lastKnown = { x: 10, z: 14 };
    sim.step();
    sim.world.snuffLamp('kuzey-bati', PLAYER_ID);
    const zBefore = boss.pos.z;
    sim.step();
    expect(boss.pos.z).toBeLessThan(zBefore);
  });
});

describe('Ember Breaker', () => {
  const combo = (def: string) => {
    const rig = createRig({ level: { spawns: [guardAhead(1.2, 'b', def)] } });
    content.upgrades.get('koz-soken').apply(rig.player.stats);
    rig.actor().hp = 500;
    // Aware, so the first blow is a dagger and not a takedown.
    rig.actor().awareness = 'alerted';
    let staggered = false;
    for (let t = 0; t < 120; t++) {
      rig.step({ attack: t % 12 === 0, aim: rig.actor().pos });
      staggered ||= rig.actor().action?.id === 'stagger';
    }
    expect(rig.of('hit').some((e) => e.damage >= 20)).toBe(true);
    return staggered;
  };

  it('staggers a guard but cannot hold Kandilci still', () => {
    expect(combo('dummy')).toBe(true);
    expect(combo('kandilci')).toBe(false);
  });
});

/**
 * The shape of the Kandilci fight (DESIGN §6, docs/BALANCE.md), from a handful of bot players and
 * deliberately wide: it catches a number or a rule that breaks the fight, not a drift of a few
 * percent. `npm run sim` measures; this only guards.
 */
describe('the Kandilci fight keeps its shape', () => {
  const careers = Array.from({ length: 10 }, (_, i) =>
    career(kandilci, { profile: 'average', seed: 1000 + i * 7919 }, content),
  );
  const stats = summarise(careers);

  it('takes an average player a few tries', () => {
    expect(stats.median).toBeGreaterThanOrEqual(2);
    expect(stats.median).toBeLessThanOrEqual(7);
    expect(stats.firstTry).toBeLessThanOrEqual(0.4);
    expect(stats.above12).toBeLessThanOrEqual(0.1);
  });

  it('ends a winning fight in two to four minutes and many losing ones near the end', () => {
    expect(stats.length[0]).toBeGreaterThan(80);
    expect(stats.length[0]).toBeLessThan(260);
    expect(stats.lastWick).toBeGreaterThan(0.2);
  });

  it('cannot be beaten by the dagger or the shadow step alone', () => {
    for (const style of ['dagger-only', 'dash-forever']) {
      const attempts = [1, 2].flatMap((n) =>
        exploit(kandilci, { style, profile: 'average', seed: 77 * n, attempts: 4 }, content),
      );
      expect(attempts.filter((a) => a.won).length, style).toBeLessThanOrEqual(1);
    }
  });

  it('can be beaten by a practised player who does everything', () => {
    const attempts = [1, 2].flatMap((n) =>
      exploit(kandilci, { style: 'balanced', profile: 'average', seed: 77 * n, attempts: 4 }, content),
    );
    expect(attempts.filter((a) => a.won).length).toBeGreaterThanOrEqual(2);
  });
});

/** Çancı and Hayalî cost too much to sample here: a few players, and only what must never happen. */
describe('the later fights keep their shape', () => {
  it('kill by pace and openings: no blow passes 24 light or 46 heavy', () => {
    const blows = content.attacks.all().filter((a) => a.id.startsWith('canci-') || a.id.startsWith('hayali-'));
    expect(blows.length).toBeGreaterThan(0);
    for (const blow of blows) expect(blow.damage, blow.id).toBeLessThanOrEqual(46);
    for (const { lightDamage, heavyDamage } of [content.balance.late.canci, content.balance.late.hayali]) {
      expect(lightDamage).toBeLessThanOrEqual(24);
      expect(heavyDamage).toBeLessThanOrEqual(46);
    }
    expect(content.balance.late.hayali.shadowDamage).toBeLessThanOrEqual(24);
  });

  it('can be beaten, but not by everyone at once', { timeout: 30_000 }, () => {
    const careers = [
      [canci, 3],
      [hayali, 1],
    ].flatMap(([mind, players]) =>
      Array.from({ length: players as number }, (_, i) =>
        career(mind as typeof canci, { profile: 'average', seed: 1000 + i * 7919 }, content),
      ),
    );
    for (const c of careers) expect(c.needed).toBeLessThanOrEqual(15);
    expect(summarise(careers).timeouts).toBeLessThanOrEqual(0.2);
    expect(careers.flatMap((c) => c.attempts).length).toBeGreaterThan(careers.length);
  });
});
