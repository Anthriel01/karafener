/** The eight cards of V1-V3 §6: what each changes, and when it joins the pool. */
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { offerCards } from '../src/sim/progression/awards';
import { recordOf } from '../src/sim/progression/record';
import { buildStats } from '../src/sim/progression/stats';
import { level, setup } from './aiFixtures';

const NEW: [string, object][] = [
  ['agir-perde', { curtainNoiseMultiplier: 0 }],
  ['kor-elek', { handlampEmberBonus: 1 }],
  ['keten-taban', { traits: ['keten-taban'] }],
  ['ip-ustasi', { ropeNoiseMultiplier: 0.5 }],
  ['kis-nefesi', { traits: ['kis-nefesi'] }],
  ['yanki', { traits: ['yanki'] }],
  ['ince-is', { traits: ['ince-is'] }],
  ['golge-kini', { echoMendBonus: 1 }],
];

/** Every card a run in this room could ever be offered. */
function pool(levelId: string, cleared: string[] = []): Set<string> {
  const { world } = setup(level({ id: levelId }));
  for (const room of cleared) recordOf(world).claimed.add(`room:${room}`);
  world.player.level = 30;
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    world.player.pendingUpgradeChoices = [];
    offerCards(world);
    for (const id of world.player.pendingUpgradeChoices) seen.add(id);
  }
  return seen;
}

describe('new cards', () => {
  it.each(NEW)('%s changes what it says', (id, expected) => {
    const card = content.upgrades.get(id);
    expect(card.maxStacks).toBe(1);
    expect(card.name && card.text).toBeTruthy();
    expect(buildStats(content, [id])).toMatchObject(expected);
  });

  it('join the pool only where their rule is in play', () => {
    const early = pool('gumruk-sokak');
    expect(early).toContain('keten-taban');
    expect(early).toContain('golge-kini');
    for (const id of ['agir-perde', 'kor-elek', 'ip-ustasi', 'kis-nefesi', 'yanki', 'ince-is']) expect(early).not.toContain(id);

    expect(pool('gumruk-avlu')).toContain('ip-ustasi');
    const salt = pool('tuz-rampa', ['gumruk-avlu']);
    expect(salt).toContain('agir-perde');
    expect(salt).toContain('kor-elek');
    expect(salt).toContain('ip-ustasi');
    expect(salt).not.toContain('yanki');

    const foundry = pool('dokum-avlu');
    for (const id of ['kis-nefesi', 'yanki', 'ince-is']) expect(foundry).toContain(id);
  });

  it('stay in the pool once the district has been crossed', () => {
    expect(pool('gumruk-vardiya', ['tuz-rampa'])).toContain('agir-perde');
  });
});

const still = level({ playerStart: { pos: { x: 12, z: 16 }, facing: 0 } });

describe('card effects', () => {
  it('kor-elek draws one ember more from a hand lantern', () => {
    const gain = (upgrade: boolean) => {
      const sim = setup(still);
      if (upgrade) sim.world.player.stats.handlampEmberBonus = 1;
      sim.world.player.embers = 0;
      sim.world.addLightPool({ pos: { x: 13, z: 16 }, radius: 2, intensity: 1, ttlMs: 1e9, source: 'handlamp' });
      sim.step({ absorb: true, aim: { x: 13, z: 16 } });
      sim.step({ aim: { x: 13, z: 16 } });
      return sim.world.player.embers;
    };
    expect(gain(false)).toBe(1);
    expect(gain(true)).toBe(2);
  });

  it('golge-kini brings one brand more back from the death shadow', () => {
    const charges = (bonus: number) => {
      const sim = setup(still);
      sim.world.player.stats.echoMendBonus = bonus;
      sim.world.player.mendCharges = 0;
      sim.world.echoes.push({ id: 'e', pos: { x: 13, z: 16 }, embers: 0, mendCharges: 1 });
      sim.step({ absorb: true, aim: { x: 13, z: 16 } });
      sim.step({ aim: { x: 13, z: 16 } });
      return sim.world.player.mendCharges;
    };
    expect(charges(0)).toBe(1);
    expect(charges(1)).toBe(2);
  });
});
