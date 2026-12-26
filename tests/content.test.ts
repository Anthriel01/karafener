import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { behaviours } from '../src/sim/ai/behaviourRegistry';
import { mechanics } from '../src/sim/bosses/mechanicRegistry';
import { checkLevel } from '../tools/levelChecks';

describe('content index', () => {
  it('loads at least one definition of each kind', () => {
    const { enemies, bosses, attacks, upgrades, lamps, levels, projectiles, animsets } = content;
    for (const lookup of [enemies, bosses, attacks, upgrades, lamps, levels, projectiles, animsets]) {
      expect(lookup.all().length).toBeGreaterThan(0);
    }
    expect(levels.has(content.startLevelId)).toBe(true);
  });

  it('has no dangling references', () => {
    for (const def of [...content.enemies.all(), ...content.bosses.all()]) {
      for (const id of def.attacks) content.attacks.get(id);
      for (const ref of def.behaviours) behaviours.get(ref.id);
      content.animsets.get(def.animset);
    }
    for (const boss of content.bosses.all()) {
      for (const phase of boss.phases) {
        for (const id of phase.attacks) content.attacks.get(id);
        for (const ref of phase.mechanics) mechanics.get(ref.id);
      }
    }
    for (const attack of content.attacks.all()) {
      if (attack.shape.kind === 'projectile') content.projectiles.get(attack.shape.projectile);
    }
    for (const id of content.bosses.all().map((b) => b.id)) expect(content.enemies.has(id)).toBe(false);
  });

  it('has valid levels', () => {
    for (const level of content.levels.all()) expect(checkLevel(level, content)).toEqual([]);
  });
});
