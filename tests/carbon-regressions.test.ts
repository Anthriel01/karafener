/** Regressions from docs/reviews/carbon-v1-sim.md, with the coordinator's rulings applied. */
import { describe, expect, it } from 'vitest';
import { ROUTE } from '../src/app/route';
import { content } from '../src/content';
import { modifiersFor } from '../src/content/modifiers';
import {
  createProfile,
  createSimulation,
  emptyCommand,
  PLAYER_ID,
  TICK_RATE,
  type PlayerCommand,
  type SimEvent,
} from '../src/sim';
import type { LevelDef } from '../src/sim/contracts/level';
import type { Modifiers } from '../src/sim/contracts/modifiers';
import type { PlayerProfile } from '../src/sim/contracts/profile';
import { sensesKey, setAwareness } from '../src/sim/contracts/senses';
import type { SimWorld } from '../src/sim/contracts/world';
import { screensBetween } from '../src/sim/world/screens';
import { offerCards } from '../src/sim/progression/awards';

const NORTH = Math.PI;
const SOUTH = 0;
const EAST = Math.PI / 2;

const makeLevel = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'fixture',
  name: 'fixture',
  size: { w: 24, d: 20 },
  theme: 'customs',
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 24, d: 20 } }],
  blockers: [],
  props: [],
  lamps: [],
  spawns: [],
  playerStart: { pos: { x: 2, z: 18 }, facing: EAST },
  exits: [],
  checkpoints: [],
  ...patch,
});

const lampAt = (id: string, x: number, z: number, keeper?: string, rope = false) => ({
  id,
  type: 'street-lamp',
  pos: { x, z },
  ...(keeper ? { keeper } : {}),
  ...(rope ? { rope: true } : {}),
});

const guardAt = (id: string, x: number, z: number, facing: number, def = 'bekci') => ({
  id,
  def,
  pos: { x, z },
  facing,
});

function boot(def: LevelDef, opts: { profile?: PlayerProfile; modifiers?: Modifiers; seed?: number } = {}) {
  const sim = createSimulation({
    level: def,
    seed: opts.seed ?? 1,
    profile: opts.profile ?? createProfile(),
    content,
    ...(opts.modifiers ? { modifiers: opts.modifiers } : {}),
  });
  const world = sim.view as unknown as SimWorld;
  const events: SimEvent[] = [];
  const step = (patch: Partial<PlayerCommand> = {}) => {
    const aim = { x: world.player.pos.x, z: world.player.pos.z };
    sim.step({ ...emptyCommand(), aim, ...patch });
    events.push(...sim.drainEvents());
  };
  const run = (seconds: number, patch: Partial<PlayerCommand> = {}) => {
    for (let t = 0; t < Math.round(seconds * TICK_RATE); t++) step(patch);
  };
  const of = <K extends SimEvent['type']>(type: K) =>
    events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);
  return { sim, world, step, run, events, of };
}

describe('carbon v1 sim regressions', () => {
  it('CARBON-V1-01a: swallowing Fenerci handlamp repeatedly cannot farm infinite Embers from a 3-wick lamp without spending wicks', () => {
    const rig = boot(
      makeLevel({
        // Player in dark within 6m of lamp & fenerci; fenerci faces away so player stays unseen.
        playerStart: { pos: { x: 10, z: 14.5 }, facing: NORTH },
        lamps: [lampAt('l1', 10, 10)],
        spawns: [guardAt('f', 10, 11, NORTH, 'fenerci')],
      }),
    );
    const lamp = rig.world.lamp('l1')!;
    let harvested = 0;
    for (let cycle = 0; cycle < 6; cycle++) {
      rig.world.player.embers = 0;
      const pool = rig.world.lightPools.find((p) => p.source === 'handlamp');
      if (!pool) break;
      const aim = { ...pool.pos };
      rig.step({ absorb: true, aim });
      rig.step({ aim });
      harvested += rig.world.player.embers;
      // Wait for 1.2s flinch + 1.5s relight + margin.
      rig.run(3.2);
    }
    // 1 initial handlamp flame + at most lamp.maxWicks (3) relights = at most 4 Embers total.
    expect(harvested).toBeLessThanOrEqual(1 + lamp.maxWicks);
  });

  it('CARBON-V1-01b: Fenerci cannot relight his handlamp through a solid wall when the burning lamp is unreachable', () => {
    const rig = boot(
      makeLevel({
        playerStart: { pos: { x: 4, z: 14 }, facing: NORTH },
        // Full-depth wall splits x < 11 from x > 12.
        blockers: [{ height: 'high', rect: { x: 11, z: 0, w: 1, d: 20 } }],
        lamps: [lampAt('sealed', 20, 10)],
        spawns: [guardAt('f', 4, 10, NORTH, 'fenerci')],
        exits: [{ rect: { x: 1, z: 0, w: 2, d: 1.5 }, to: 'end' }],
      }),
    );
    rig.step({ absorb: true, aim: { x: 4, z: 10 } });
    rig.step({ aim: { x: 4, z: 10 } });
    rig.run(3.5);
    expect(rig.of('handlamp:lit')).toHaveLength(0);
    expect(rig.world.lightPools).toHaveLength(0);
  });

  it('CARBON-V1-01c: alerted Fenerci without a light does not starve visible melee guards of squad attack tokens while retreating to a door', () => {
    const rig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 12 }, facing: NORTH },
        lamps: [],
        spawns: [
          // Two alerted bearers start closest to the player (receiving both squad tokens), then lose their handlamps.
          guardAt('f1', 11.5, 10.9, SOUTH, 'fenerci'),
          guardAt('f2', 12.5, 10.9, SOUTH, 'fenerci'),
          // Visible melee guard right in front of the player.
          guardAt('g1', 12, 10.5, SOUTH, 'bekci'),
        ],
        exits: [{ rect: { x: 11, z: 0, w: 2, d: 1.5 }, to: 'end' }],
      }),
    );
    rig.world.addLightPool({ pos: { x: 12, z: 11.5 }, radius: 4, intensity: 1, ttlMs: 10000, source: 'effect' });
    for (const a of rig.world.actors) {
      a.lastKnown = { ...rig.world.player.pos };
      a.state.get(sensesKey).sees = true;
      setAwareness(rig.world, a, 'alerted');
    }
    // Step once so f1 & f2 acquire both maxAttackers=2 tokens, then extinguish their handlamps.
    rig.step();
    rig.world.lightPools.splice(
      0,
      rig.world.lightPools.length,
      rig.world.lightPools.find((p) => p.source === 'effect')!,
    );
    // Wait past the 1.2s handlamp flinch; f1 & f2 now run to the exit door under `relamp` while still holding both tokens.
    rig.run(2.5);
    const guardSwings = rig.of('attack:started').filter((e) => e.actorId === rig.world.actors[2]!.id);
    expect(guardSwings.length).toBeGreaterThan(0);
  });

  it('CARBON-V1-02a: Gölge spawned in darkness starts dissolved on tick 0, and a Gölge whose lamp is snuffed does not perceive or shout on that dark tick', () => {
    const darkSpawn = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 11.2 }, facing: NORTH },
        lamps: [],
        spawns: [guardAt('s', 12, 10, NORTH, 'golge')],
      }),
    );

    // Lit shade at z=10, rope lamp at z=9.5; cutting the rope on tick T sets shade.band=0 in LightSystem (#11),
    // yet PerceptionSystem (#13) still runs on the shade before updateShades (#3 on tick T+1) and raises suspicion from the crash!
    const darkTick = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 8.5 }, facing: SOUTH },
        lamps: [lampAt('hung', 12, 9.5, undefined, true)],
        spawns: [guardAt('s', 12, 10.5, NORTH, 'golge')],
      }),
    );
    darkTick.step({ attack: true, aim: { x: 12, z: 9.5 } });
    // Advance only until the active dagger frame cuts the rope (before the next tick's AI wipes suspicion).
    for (let i = 0; i < 15 && !darkTick.world.lamp('hung')!.cut; i++) {
      darkTick.step({ aim: { x: 12, z: 9.5 } });
    }
    expect(darkTick.world.actors[0]!.band).toBe(0);
    expect([Boolean(darkSpawn.sim.view.actors[0]!.dissolved), Boolean(darkTick.world.actors[0]!.dissolved)]).toEqual([
      true,
      true,
    ]);
  });

  it('CARBON-V1-02b: Gölge dissolved during startled window resets calm and does not emit a delayed alarm:shout 30s later when relit', () => {
    const rig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 13 }, facing: NORTH },
        lamps: [lampAt('l', 12, 11.5)],
        spawns: [guardAt('s', 12, 10, SOUTH, 'golge')],
      }),
    );
    const shade = rig.world.actors[0]!;
    // Wait until the shade spots the player and enters the 0.4s startled catch-window.
    for (let i = 0; i < 180 && shade.awareness !== 'startled'; i++) rig.step();
    expect(shade.awareness).toBe('startled');
    // Move player away into dark and snuff the lamp to dissolve the shade.
    rig.world.player.pos = { x: 2, z: 18 };
    rig.world.snuffLamp('l', PLAYER_ID);
    rig.run(30);
    expect(shade.dissolved).toBe(true);
    // Light returns 30s later while player is nowhere near.
    rig.world.relightLamp('l', null);
    rig.run(1.5);
    expect(rig.of('alarm:shout')).toHaveLength(0);
    expect(shade.awareness).not.toBe('alerted');
  });

  it('CARBON-V1-02c: a killed Gölge puppet is not solid in darkness and does not trigger discover-body in band 0', () => {
    const rig = boot(
      makeLevel({
        lamps: [lampAt('l', 12, 9)],
        spawns: [guardAt('s', 12, 10, SOUTH, 'golge'), guardAt('g', 12, 13, NORTH, 'bekci')],
      }),
    );
    const shade = rig.world.actors[0]!;
    rig.world.emit('request:damage', {
      sourceId: PLAYER_ID,
      targetId: shade.id,
      attackId: 'dagger-1',
      damage: 100,
      hitstopMs: 0,
      kind: 'melee',
    });
    rig.step();
    expect(shade.alive).toBe(false);
    // Put out all light: in band 0 a shadow puppet is not a physical corpse.
    rig.world.snuffLamp('l', rig.world.actors[1]!.id);
    rig.world.actors[1]!.pos = { x: 12, z: 11 };
    rig.run(1);
    expect(rig.of('alarm:shout')).toHaveLength(0);
  });

  it('CARBON-V1-03: tripping 3rd-step summon or killing dynamically spawned puppets does not grant extra/infinite XP beyond level.spawns', () => {
    const room = makeLevel({
      id: 'xp-room',
      playerStart: { pos: { x: 12, z: 18 }, facing: NORTH },
      lamps: [lampAt('a', 4, 14, 'g'), lampAt('b', 12, 14, 'g'), lampAt('c', 20, 14, 'g')],
      spawns: [guardAt('g', 6, 8, NORTH, 'bekci')],
      exits: [{ rect: { x: 11, z: 17, w: 2, d: 2 }, to: 'end' }],
    });
    // Stealth run: absorb 2 lamps + exit (claims room + guard + 2 lamps; add 15 for 3rd lamp to compare enemy XP fairly).
    const quiet = boot(room);
    quiet.world.snuffLamp('a', PLAYER_ID);
    quiet.world.snuffLamp('b', PLAYER_ID);
    quiet.step(); // steps on exit rect

    // Loud run: absorb all 3 lamps (summoning 'ihbar' fenerci) + exit.
    const loud = boot(room);
    loud.world.snuffLamp('a', PLAYER_ID);
    loud.world.snuffLamp('b', PLAYER_ID);
    loud.world.snuffLamp('c', PLAYER_ID);
    loud.step(); // steps on exit rect

    const quietEnemyXp = quiet
      .of('xp:gained')
      .filter((e) => e.sourceId.startsWith('enemy:'))
      .reduce((s, e) => s + e.amount, 0);
    const loudEnemyXp = loud
      .of('xp:gained')
      .filter((e) => e.sourceId.startsWith('enemy:'))
      .reduce((s, e) => s + e.amount, 0);

    const puppets = boot(makeLevel({ lamps: [lampAt('l', 12, 10)] }));
    for (let i = 1; i <= 3; i++) {
      const p = puppets.world.spawnActor({ id: `boss-puppet-${i}`, def: 'golge', pos: { x: 12, z: 10 }, facing: SOUTH });
      puppets.world.emit('request:damage', {
        sourceId: PLAYER_ID,
        targetId: p.id,
        attackId: 'dagger-1',
        damage: 99,
        hitstopMs: 0,
        kind: 'melee',
      });
    }
    puppets.step();
    const puppetXp = puppets
      .of('xp:gained')
      .filter((e) => e.sourceId.startsWith('enemy:'))
      .reduce((s, e) => s + e.amount, 0);

    expect([loudEnemyXp, puppetXp]).toEqual([quietEnemyXp, 0]);
  });

  it('CARBON-V1-04a: dagger and arrow cannot cut a lamp rope through an indestructible iron kafes', () => {
    const daggerRig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 10.95 }, facing: NORTH },
        screens: [{ id: 'bars', kind: 'kafes', rect: { x: 8, z: 10.25, w: 8, d: 0.2 } }],
        lamps: [lampAt('hung', 12, 10.0, undefined, true)],
      }),
    );
    daggerRig.step({ attack: true, aim: { x: 12, z: 10 } });
    daggerRig.run(0.4, { aim: { x: 12, z: 10 } });

    const arrowRig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 15 }, facing: NORTH },
        screens: [{ id: 'bars', kind: 'kafes', rect: { x: 8, z: 10.25, w: 8, d: 0.2 } }],
        lamps: [lampAt('hung', 12, 10.15, undefined, true)],
      }),
    );
    arrowRig.world.player.embers = 1;
    arrowRig.run(1.1, { shoot: true, aim: { x: 12, z: 9 } });
    arrowRig.run(0.5, { aim: { x: 12, z: 9 } });

    expect([daggerRig.world.lamp('hung')!.cut, arrowRig.world.lamp('hung')!.cut]).toEqual([false, false]);
  });

  it('CARBON-V1-04b: absorbing a rope lamp and then cutting it while dark does not grant BOTH an Ember and cancel the keeper response', () => {
    const rig = boot(
      makeLevel({
        size: { w: 24, d: 26 },
        playerStart: { pos: { x: 12, z: 11 }, facing: NORTH },
        lamps: [lampAt('hung', 12, 10, 'k', true)],
        // Keeper 14m away (> 12m rope crash radius).
        spawns: [guardAt('k', 12, 24, NORTH, 'bekci')],
      }),
    );
    const aim = { x: 12, z: 10 };
    rig.step({ absorb: true, aim });
    rig.step({ aim });
    expect(rig.world.player.embers).toBe(1);
    // Immediately cut the already-extinguished lamp.
    rig.step({ attack: true, aim });
    rig.run(4, { aim });
    expect(rig.world.lamp('hung')!.cut).toBe(true);
    expect(rig.world.actors[0]!.pos.z).toBeLessThan(23);
  });

  it('CARBON-V1-05a: player dagger cannot tear Hayali stage curtains open in Phase 1 before 66% HP', () => {
    const perde = content.levels.get('perde-sahnesi');
    const rig = boot({
      ...perde,
      playerStart: { pos: { x: 12, z: 9.55 }, facing: NORTH },
    });
    rig.step({ attack: true, aim: { x: 12, z: 8.5 } });
    rig.run(0.5, { aim: { x: 12, z: 8.5 } });
    expect(rig.world.screens.find((s) => s.id === 'orta')!.torn).toBe(false);
    expect(rig.world.tearScreen('orta', rig.world.actors[0]!.id)).toBe(true);
  });

  it('CARBON-V1-05b: sight does not pass as a shadow through two separate opaque perde curtains across a dark gap', () => {
    const doubleCurtain = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 15 }, facing: NORTH },
        screens: [
          { id: 'c1', kind: 'perde', rect: { x: 6, z: 8, w: 12, d: 0.2 } },
          { id: 'c2', kind: 'perde', rect: { x: 6, z: 13.5, w: 12, d: 0.2 } },
        ],
        lamps: [lampAt('back', 12, 15.5)],
        spawns: [guardAt('g', 12, 6, SOUTH, 'bekci')],
      }),
    );
    doubleCurtain.run(1);

    expect(doubleCurtain.world.actors[0]!.suspicion).toBe(0);
  });

  it('ruling: swallowing follows the light, through a lattice at any distance', () => {
    const farLattice = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 14 }, facing: NORTH },
        screens: [{ id: 'bars', kind: 'kafes', rect: { x: 6, z: 11.5, w: 12, d: 0.2 } }],
        lamps: [lampAt('far', 12, 9)],
      }),
    );
    farLattice.step({ absorb: true, aim: { x: 12, z: 9 } });
    farLattice.step({ aim: { x: 12, z: 9 } });
    expect(farLattice.world.lamp('far')!.lit).toBe(false);
  });

  it('CARBON-V1-05c: alerted crossbowman behind a kafes (< 3m) routes around instead of firing bolts into iron bars forever', () => {
    const rig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 3.6 }, facing: NORTH },
        // Side pillars prevent 3m lateral retreat leap, while wide aisles south of z=2.2 let him walk around the lattice.
        blockers: [
          // Far enough from the lattice ends for a body to pass (the proof's pillars sealed him in).
          { height: 'high', rect: { x: 8.6, z: 0, w: 0.8, d: 2.0 } },
          { height: 'high', rect: { x: 14.6, z: 0, w: 0.8, d: 2.0 } },
        ],
        screens: [{ id: 'bars', kind: 'kafes', rect: { x: 10.5, z: 2.5, w: 3, d: 0.2 } }],
        lamps: [lampAt('l', 12, 4)],
        spawns: [guardAt('xbow', 12, 1.0, SOUTH, 'arbaletci')],
      }),
    );
    const xbow = rig.world.actors[0]!;
    xbow.lastKnown = { ...rig.world.player.pos };
    setAwareness(rig.world, xbow, 'alerted');
    let barredShots = 0;
    let seen = 0;
    for (let t = 0; t < 8 * TICK_RATE; t++) {
      const barred = screensBetween(rig.world.screens, xbow.pos, rig.world.player.pos).length > 0;
      rig.step();
      const shots = rig.of('request:projectile').length;
      if (barred) barredShots += shots - seen;
      seen = shots;
    }
    expect(barredShots).toBe(0);
    expect(screensBetween(rig.world.screens, xbow.pos, rig.world.player.pos)).toHaveLength(0);
  });

  it('CARBON-V1-06: curfew lantern law does not pass while sprinting into an obstacle, cauterizing (mend), or carrying a concealed kalin-cam lantern', () => {
    const profile = createProfile();
    profile.upgrades = ['kalin-cam'];
    const rig = boot(
      makeLevel({
        curfew: { bellAtMs: 60000 },
        playerStart: { pos: { x: 12, z: 16 }, facing: NORTH },
        blockers: [{ height: 'low', rect: { x: 10, z: 14.8, w: 4, d: 0.6 } }],
        lamps: [lampAt('l', 12, 16.5)],
        spawns: [guardAt('g', 12, 8, SOUTH, 'bekci')],
      }),
      { profile },
    );
    rig.world.player.embers = 3;
    rig.world.player.hp = 50;
    // 1) kalin-cam conceals the lantern at 3 Embers (lanternExposed === false), AND player sprints (!sneak) into low crate.
    rig.run(0.5, { move: { x: 0, z: -1 }, sneak: false });
    const sprintPassing = rig.world.curfew!.passing;

    const mendRig = boot(
      makeLevel({
        curfew: { bellAtMs: 60000 },
        playerStart: { pos: { x: 12, z: 16 }, facing: NORTH },
        lamps: [lampAt('l', 12, 16.5)],
        spawns: [guardAt('g', 12, 8, SOUTH, 'bekci')],
      }),
    );
    mendRig.world.player.embers = 3;
    mendRig.world.player.hp = 50;
    mendRig.run(0.5, { mend: true });

    expect(rig.world.player.lanternExposed).toBe(false);
    expect([sprintPassing, mendRig.world.curfew!.passing]).toEqual([false, false]);
  });

  it('CARBON-V1-07: stateHash includes LightService moving-pool cadence so identical hashes cannot diverge on later ticks', () => {
    const room = makeLevel({
      spawns: [
        {
          ...guardAt('f', 6, 10, EAST, 'fenerci'),
          patrol: [{ pos: { x: 18, z: 10 }, waitMs: 0 }],
        },
      ],
    });
    const a = boot(room);
    const b = boot(room);
    // On tick 5 -> 6 (`world.tick === 5` then `6`), both worlds refresh at `world.tick === 6` (`lastPoolTick = 6`),
    // EXCEPT `b` carries a zero-intensity pool across tick 6 -> 7 so `b`'s `lastPoolTick` becomes 7 while `a`'s stays 6!
    a.run(6 / 60);
    b.run(6 / 60);
    a.world.nextId();
    const transient = b.world.addLightPool({ pos: { x: 1, z: 1 }, radius: 0.1, intensity: 0, ttlMs: 25, source: 'effect' });
    // Step tick 6 (both refresh! lastPoolTick=6 on both) and tick 7 (`b` expires transient -> `b` refreshes at tick 7 while `f` moved <0.005m if stopped, so stop `f` on tick 7 then resume!).
    a.world.actors[0]!.hitstopMs = 20;
    b.world.actors[0]!.hitstopMs = 20;
    a.run(2 / 60);
    b.run(2 / 60);
    expect(b.world.lightPools.some((p) => p.id === transient.id)).toBe(false);
    // At world.tick === 8: `a` and `b` have IDENTICAL entities, positions, light grid, RNG, issuedIds, and StateBags!
    expect(a.sim.stateHash()).toBe(b.sim.stateHash());
    // Step 5 more ticks to world.tick === 13 (`12 - 6 >= 6` fires on `a` at tick 12, while `12 - 7 = 5 < 6` skips on `b`!):
    a.run(5 / 60);
    b.run(5 / 60);
    expect(a.sim.stateHash()).toBe(b.sim.stateHash());
  });

  it('CARBON-V1-08: fromLevelId mechanic cards enter the pool in later rooms (e.g. Ayni Gece daily run on dokum-potahane) without prior claimedXp', () => {
    const potahane = content.levels.get('dokum-potahane');
    const rig = boot(potahane);
    rig.world.player.level = 25;
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      rig.world.player.pendingUpgradeChoices = [];
      offerCards(rig.world);
      for (const id of rig.world.player.pendingUpgradeChoices) seen.add(id);
    }
    // dokum-potahane actively uses zemheri, conduits, screens, handlamp, and rope.
    expect(seen).toContain('kis-nefesi');
    expect(seen).toContain('yanki');
    expect(seen).toContain('agir-perde');
    expect(seen).toContain('kor-elek');
  });

  it('CARBON-V1-09: under Uyanik Gece (startUneasy), a 3rd-step summoned Fenerci never settles back to unaware', () => {
    const rig = boot(
      makeLevel({
        lamps: [lampAt('a', 4, 4), lampAt('b', 12, 4), lampAt('c', 20, 4)],
        spawns: [guardAt('g1', 12, 14, SOUTH), guardAt('g2', 16, 14, SOUTH)],
        exits: [{ rect: { x: 21, z: 17, w: 2, d: 2 }, to: 'end' }],
      }),
      { modifiers: modifiersFor('gece', ['uyanik-gece']) },
    );
    rig.world.snuffLamp('a', PLAYER_ID);
    rig.world.snuffLamp('b', PLAYER_ID);
    rig.world.snuffLamp('c', PLAYER_ID);
    rig.step();
    const summoned = rig.world.actors.find((a) => a.defId === 'fenerci')!;
    expect(summoned).toBeDefined();
    // Let him walk over, finish investigating, and decay suspicion completely.
    rig.run(25);
    expect(summoned.awareness).toBe('uneasy');
  });

  it('CARBON-V1-10a: striking Cirak during his 0.4s startled catch-window mutes his alarm instead of immediately ringing on alerted', () => {
    const rig = boot(
      makeLevel({
        playerStart: { pos: { x: 12, z: 13 }, facing: NORTH },
        lamps: [lampAt('l', 12, 12.5)],
        spawns: [guardAt('c', 12, 10, SOUTH, 'cirak'), guardAt('ally', 20, 10, SOUTH, 'bekci')],
      }),
    );
    const cirak = rig.world.actors[0]!;
    for (let i = 0; i < 180 && cirak.awareness !== 'startled'; i++) rig.step();
    expect(cirak.awareness).toBe('startled');
    // Strike him during the 0.4s catch-window (sets senses.muted = true).
    rig.world.emit('request:damage', {
      sourceId: PLAYER_ID,
      targetId: cirak.id,
      attackId: 'dagger-1',
      damage: 12,
      hitstopMs: 0,
      kind: 'melee',
    });
    rig.run(2);
    expect(rig.of('handbell:rung')).toHaveLength(0);
  });

  it('CARBON-V1-10b: Zirhli never turns faster while calm/searching than his 120 deg/s alerted turn cap', () => {
    const rig = boot(
      makeLevel({
        spawns: [guardAt('z', 12, 10, NORTH, 'zirhli')],
      }),
    );
    const zirhli = rig.world.actors[0]!;
    zirhli.lastKnown = { x: 12, z: 15 }; // due SOUTH (180 deg behind NORTH)
    setAwareness(rig.world, zirhli, 'searching');
    const before = zirhli.facing;
    rig.step();
    const turned = Math.abs(Math.atan2(Math.sin(zirhli.facing - before), Math.cos(zirhli.facing - before)));
    expect(turned).toBeLessThanOrEqual((120 * Math.PI) / 180 / TICK_RATE + 1e-6);
  });

  it('ruling: a shade comes back Habersiz', () => {
    const rig = boot(makeLevel({ lamps: [lampAt('l', 12, 9)], spawns: [guardAt('s', 12, 10, SOUTH, 'golge')] }));
    const shade = rig.world.actors[0]!;
    shade.lastKnown = { x: 12, z: 14 };
    setAwareness(rig.world, shade, 'searching');
    rig.world.snuffLamp('l', PLAYER_ID);
    rig.run(0.2);
    rig.world.relightLamp('l', null);
    rig.run(1);
    expect(shade.dissolved).toBe(false);
    expect([shade.awareness, shade.lastKnown, shade.suspicion]).toEqual(['unaware', null, 0]);
  });

  it('CARBON-V1-06: a takedown breaks the lantern law like any strike', () => {
    const rig = boot(
      makeLevel({
        curfew: { bellAtMs: 60000 },
        playerStart: { pos: { x: 12, z: 11 }, facing: NORTH },
        spawns: [guardAt('g', 12, 10, NORTH, 'bekci')],
      }),
    );
    rig.world.player.embers = 3;
    rig.step();
    expect(rig.world.curfew!.passing).toBe(true);
    rig.step({ attack: true, aim: { x: 12, z: 10 } });
    rig.run(1.5);
    expect(rig.of('takedown')).toHaveLength(1);
    expect(rig.world.curfew!.passing).toBe(false);
  });

  it('CARBON-V1-08: the campaign order the cards follow is the route the app walks', () => {
    expect(content.balance.progression.rooms).toEqual([...new Set(ROUTE)]);
  });

  it('CARBON-V1-09: a suspicious bearer already in the room is the one the ladder sends', () => {
    const rig = boot(
      makeLevel({
        lamps: [lampAt('a', 4, 4), lampAt('b', 12, 4), lampAt('c', 20, 4)],
        spawns: [guardAt('g', 12, 14, SOUTH), guardAt('f', 18, 14, SOUTH, 'fenerci')],
      }),
    );
    const bearer = rig.world.actors[1]!;
    setAwareness(rig.world, bearer, 'suspicious');
    for (const id of ['a', 'b', 'c']) rig.world.snuffLamp(id, PLAYER_ID);
    expect(bearer.state.get(sensesKey).interest).toEqual({ x: 20, z: 4 });
  });
});
