import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createProfile, xpToNext } from '../src/sim';
import { buildStats } from '../src/sim/progression/stats';
import { createRig, guardAhead, PLAYER_START, ticks, type Rig } from './helpers/rig';

describe('xp curve (DESIGN §5)', () => {
  const curve = content.balance.progression;
  it('matches the designed values and never passes the cap', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => xpToNext(n, curve))).toEqual([200, 250, 290, 325, 360, 390, 415]);
    expect(xpToNext(100, curve)).toBeLessThanOrEqual(600);
  });

  it('brings an average run to level 6-7 at the boss', () => {
    // Three rooms: 6 lamps, 7 enemies, 3 secrets (E's v0 layout). Exit pays every enemy either way.
    const { rewards, roomXp } = curve;
    const rooms = ['gumruk-sokak', 'gumruk-avlu', 'gumruk-esik'].reduce((sum, id) => sum + (roomXp[id] ?? 0), 0);
    const levelAt = (xp: number) => {
      let level = 1;
      for (let left = xp; left >= xpToNext(level, curve); level++) left -= xpToNext(level, curve);
      return level;
    };
    const enemies = 7 * content.enemies.get('bekci').xp;
    expect(levelAt(rooms + enemies)).toBe(6);
    expect(levelAt(rooms + enemies + 6 * rewards.lamp + 3 * rewards.secret)).toBe(7);
  });
});

const lamp = { id: 'l1', type: 'street-lamp', pos: { x: 10, z: 13 } };
const exit = { rect: { x: 9, z: 14, w: 2, d: 2 }, to: 'end' };

function absorb(rig: Rig): void {
  rig.run(3, { absorb: true, aim: lamp.pos });
  rig.step({ aim: lamp.pos });
}

describe('xp claims', () => {
  it('pays a lamp once, also after it is relit', () => {
    const rig = createRig({ level: { lamps: [lamp] } });
    absorb(rig);
    rig.world.relightLamp('l1', null);
    absorb(rig);
    expect(rig.of('xp:gained').map((e) => e.sourceId)).toEqual(['lamp:fixture:l1']);
    expect(rig.player.xp).toBe(15);
    expect(rig.world.services.progression.snapshotProfile(rig.world).claimedXp).toEqual(['lamp:fixture:l1']);
  });

  it('remembers claims from the profile', () => {
    const rig = createRig({ level: { lamps: [lamp] }, profile: { claimedXp: ['lamp:fixture:l1'] } });
    absorb(rig);
    expect(rig.player.xp).toBe(0);
  });

  it('pays the same for a takedown as for slipping past', () => {
    const total = (kill: boolean) => {
      const rig = createRig({ level: { spawns: [guardAhead()], exits: [exit] } });
      if (kill) rig.press('attack', 40);
      rig.player.pos = { x: 10, z: 15 };
      rig.run(3);
      expect(rig.of('room:exit')).toHaveLength(1);
      return rig.player.xp;
    };
    expect(total(true)).toBe(total(false));
    expect(total(false)).toBe(40 + 100);
  });

  it('pays a secret on interact, once', () => {
    const rig = createRig({ level: { secrets: [{ id: 's', pos: PLAYER_START }] } });
    rig.run(5);
    expect(rig.player.xp).toBe(0);
    rig.press('interact');
    rig.press('interact');
    expect(rig.player.xp).toBe(50);
  });

  it('keeps a boss exit shut while the boss lives', () => {
    const rig = createRig({
      level: { spawns: [guardAhead(5, 'b', 'kandilci')], exits: [{ ...exit, requires: 'boss' }] },
    });
    rig.player.pos = { x: 10, z: 15 };
    rig.run(3);
    expect(rig.of('room:exit')).toHaveLength(0);
  });
});

describe('level up', () => {
  const secrets = [{ id: 's', pos: PLAYER_START }];

  it('offers two cards, the same ones for the same seed', () => {
    const offer = (seed: number) => {
      const rig = createRig({ seed, level: { secrets }, profile: { xp: 180 } });
      rig.press('interact');
      expect(rig.player).toMatchObject({ level: 2, xp: 30, xpToNext: 250 });
      expect(rig.of('level:up')).toHaveLength(1);
      return rig.player.pendingUpgradeChoices;
    };
    expect(offer(3)).toHaveLength(2);
    expect(new Set(offer(3)).size).toBe(2);
    expect(offer(3)).toEqual(offer(3));
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => offer(s).join())).size).toBeGreaterThan(1);
  });

  it('offers a choice owed from before, one level at a time', () => {
    const rig = createRig({ profile: { level: 3 } });
    expect(rig.player.pendingUpgradeChoices).toHaveLength(2);
    rig.world.services.progression.applyUpgrade(rig.world, rig.player.pendingUpgradeChoices[0]!);
    expect(rig.player.pendingUpgradeChoices).toHaveLength(2);
    rig.world.services.progression.applyUpgrade(rig.world, rig.player.pendingUpgradeChoices[0]!);
    expect(rig.player.pendingUpgradeChoices).toHaveLength(0);
  });
});

describe('checkpoints and death shadows', () => {
  const die = (rig: Rig) => {
    rig.world.emit('request:damage', {
      sourceId: 99,
      targetId: rig.player.id,
      attackId: 'guard-strike',
      damage: 999,
      hitstopMs: 0,
      kind: 'hazard',
    });
    rig.step();
    return rig.world.services.progression.snapshotProfile(rig.world);
  };

  it('saves the checkpoint and refills mend charges once', () => {
    const rig = createRig({ level: { checkpoints: [{ id: 'gate', pos: { x: 10, z: 12 } }] } });
    rig.player.mendCharges = 1;
    rig.run(10, { move: { x: 0, z: 1 } });
    expect(rig.of('checkpoint:reached')).toHaveLength(1);
    expect(rig.player.mendCharges).toBe(content.balance.mend.chargesPerRest);
    expect(die(rig).checkpoint).toEqual({ levelId: 'fixture', checkpointId: 'gate' });
  });

  it('leaves the shadow in the last safe dark of the final three seconds', () => {
    const rig = createRig();
    rig.light(2, { x: 0, z: 12, w: 30, d: 18 });
    rig.run(5);
    rig.player.pos = { x: 10, z: 20 };
    rig.run(60);
    const profile = die(rig);
    expect(profile.deaths).toBe(1);
    expect(profile.echoes).toHaveLength(1);
    expect(profile.echoes[0]).toMatchObject({ pos: PLAYER_START, embers: content.balance.progression.echo.embers, mendCharges: 0 });
  });

  it('keeps at most a stack of them, and gives mend charges in a boss room', () => {
    const { maxStacked, bossMendCharges, embers } = content.balance.progression.echo;
    let profile = createProfile();
    for (let i = 0; i < maxStacked + 2; i++) {
      const rig = createRig({ level: { spawns: [guardAhead(12, 'b', 'kandilci')] }, profile });
      profile = die(rig);
    }
    expect(profile.echoes.map((e) => e.id)).toEqual(Array.from({ length: maxStacked }, (_, i) => `echo:fixture:${i + 3}`));
    expect(profile.echoes[0]?.mendCharges).toBe(bossMendCharges);

    const back = createRig({ level: { spawns: [guardAhead(12, 'b', 'kandilci')] }, profile });
    const echo = back.world.echoes[0]!;
    back.run(3, { absorb: true, aim: echo.pos });
    back.step({ aim: echo.pos });
    expect(back.player).toMatchObject({
      embers: Math.min(embers, back.player.emberCap),
      mendCharges: content.balance.mend.chargesPerRest + bossMendCharges,
    });
    expect(back.world.services.progression.snapshotProfile(back.world).echoes).toHaveLength(maxStacked - 1);
  });

  it('clears the shadows on victory', () => {
    const profile = die(createRig({ level: { spawns: [guardAhead(12, 'b', 'kandilci')] } }));
    const rig = createRig({ level: { spawns: [guardAhead(12, 'b', 'kandilci')] }, profile });
    rig.actor().hp = 1;
    rig.actor().phase = 2;
    rig.world.emit('request:damage', {
      sourceId: rig.player.id,
      targetId: rig.actor().id,
      attackId: 'dagger-1',
      damage: 12,
      hitstopMs: 0,
      kind: 'melee',
    });
    expect(rig.world.echoes).toHaveLength(0);
    expect(rig.world.services.progression.snapshotProfile(rig.world).echoes).toHaveLength(0);
  });
});

describe('upgrade cards', () => {
  const base = buildStats(content, []);
  const cards: [string, number, object][] = [
    ['uzun-koz', 1, { arrowLightMs: 9000, arrowLightRadius: 3 }],
    ['genis-hazne', 2, { emberCap: 5, lanternRevealThreshold: 3 }],
    ['kalin-cam', 1, { lanternRevealThreshold: 4 }],
    ['uzun-kol', 2, { absorbRange: 8 }],
    ['is-perdesi', 1, { traits: ['shade-step'] }],
    ['sessiz-bicak', 1, { traits: ['silent-takedown'] }],
    ['son-nefes', 1, { traits: ['last-breath'] }],
    ['yankili-ok', 1, { traits: ['echo-arrow'] }],
    ['cift-adim', 1, { dashStaminaCost: 25 }],
    ['sicak-el', 1, { mendHoldMs: Math.round((content.balance.mend.holdMs * 2) / 3), traits: ['quiet-mend'] }],
    ['karanlik-dis', 1, { traits: ['dark-bite'] }],
    ['kuru-fitil', 1, { traits: ['dry-wick'] }],
    ['ince-taban', 1, { sneakSpeed: base.sneakSpeed * 1.2 }],
    ['koz-soken', 1, { traits: ['ember-breaker'] }],
    ['agir-perde', 1, { curtainNoiseMultiplier: 0 }],
    ['kor-elek', 1, { handlampEmberBonus: 1 }],
    ['keten-taban', 1, { traits: ['keten-taban'] }],
    ['ip-ustasi', 1, { ropeNoiseMultiplier: 0.5 }],
    ['kis-nefesi', 1, { traits: ['kis-nefesi'] }],
    ['yanki', 1, { traits: ['yanki'] }],
    ['ince-is', 1, { traits: ['ince-is'] }],
    ['golge-kini', 1, { echoMendBonus: 1 }],
  ];

  it('are exactly the fourteen of the specification and the eight of V1-V3', () => {
    expect(content.upgrades.all().map((c) => c.id)).toEqual(cards.map(([id]) => id).sort());
    for (const card of content.upgrades.all()) expect(card.name && card.text).toBeTruthy();
  });

  it.each(cards)('%s changes what it says', (id, stacks, expected) => {
    expect(content.upgrades.get(id).maxStacks).toBe(stacks);
    expect(buildStats(content, Array<string>(stacks).fill(id))).toMatchObject(expected);
  });

  const owning = (id: string, level: Parameters<typeof createRig>[0] = {}) =>
    createRig({ ...level, profile: { level: 2, upgrades: [id] } });

  it('is-perdesi leaves a dark stain where the step began', () => {
    const rig = owning('is-perdesi');
    rig.press('dash');
    expect(rig.world.lightPools[0]).toMatchObject({ source: 'soot', radius: 1.5, totalMs: 1500, pos: PLAYER_START });
  });

  it('sessiz-bicak makes a silent takedown whose body stays unfound', () => {
    const noisy = createRig({ level: { spawns: [guardAhead()] } });
    noisy.press('attack');
    expect(noisy.of('noise')).toHaveLength(1);
    const quiet = owning('sessiz-bicak', { level: { spawns: [guardAhead()] } });
    quiet.press('attack');
    expect(quiet.of('noise')).toHaveLength(0);
    expect(quiet.actor().bodyHidden).toBe(true);
  });

  it('son-nefes pays an ember when the victim left its lamp dark', () => {
    const rig = owning('son-nefes', {
      level: { spawns: [guardAhead()], lamps: [{ ...lamp, keeper: 'g1' }] },
    });
    rig.world.snuffLamp('l1', rig.player.id);
    rig.press('attack');
    expect(rig.player.embers).toBe(1);
  });

  it('yankili-ok is heard half as far again', () => {
    const rig = owning('yankili-ok');
    rig.player.embers = 1;
    rig.run(60, { shoot: true });
    rig.run(70);
    expect(rig.of('noise').find((n) => n.kind === 'arrow')?.radius).toBe(9);
  });

  it('cift-adim steps for 25', () => {
    const rig = owning('cift-adim');
    rig.press('dash');
    expect(rig.player.stamina).toBe(75);
  });

  it('sicak-el mends in two thirds of the time without lighting you up', () => {
    const rig = owning('sicak-el');
    Object.assign(rig.player, { hp: 30, embers: 1 });
    rig.run(10, { mend: true });
    expect(rig.player.band).toBe(0);
    rig.run(ticks(rig.player.stats.mendHoldMs) - 9, { mend: true });
    expect(rig.player.hp).toBe(30 + content.balance.mend.heal);
  });

  it('karanlik-dis adds 30% to the first blade from the dark, every 5 s', () => {
    const rig = owning('karanlik-dis', { level: { spawns: [guardAhead()] } });
    rig.actor().awareness = 'alerted';
    rig.press('attack', 60);
    rig.press('attack', 60);
    rig.run(ticks(4000));
    rig.actor().hp = 60;
    rig.press('attack', 20);
    expect(rig.of('hit').map((h) => +h.damage.toFixed(2))).toEqual([15.6, 12, 15.6]);
  });

  it('kuru-fitil makes the lamp you took slower to relight', () => {
    const rig = owning('kuru-fitil', { level: { lamps: [lamp] } });
    absorb(rig);
    expect(rig.world.lamps[0]!.relightMs).toBe(7000);
  });

  it('koz-soken breaks the parry with the third blade and staggers for 0.8 s', () => {
    const play = (id: string) => {
      const rig = owning(id, { level: { spawns: [guardAhead()] } });
      rig.actor().awareness = 'alerted';
      rig.light(2);
      // The first two swings miss, so the finisher is the guard's first blade.
      rig.actor().pos = { x: 20, z: 20 };
      rig.press('attack', 12);
      rig.press('attack', 14);
      rig.actor().pos = { x: 10, z: 11 };
      rig.press('attack', 24);
      return rig;
    };
    const plain = play('kalin-cam');
    expect(plain.of('blocked')).toHaveLength(1);
    const breaker = play('koz-soken');
    expect(breaker.of('blocked')).toHaveLength(0);
    expect(breaker.actor().action).toMatchObject({ id: 'stagger', durations: { recover: 800 } });
  });
});
