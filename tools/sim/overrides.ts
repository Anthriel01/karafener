/**
 * Numbers patched over the shipped content, for tuning sweeps: `--set boss.hp=1400,mend.heal=30`.
 *
 *   boss.<field>            a number on the boss definition (hp, attackGapMs, litDamageMultiplier...)
 *   phase.<n>.at            hp fraction where phase n (2, 3...) starts
 *   mech.<mechanic>.<key>   config of that mechanic, in every phase
 *   light, heavy            damage of the boss's weakest and strongest damaging attacks
 *   attack.<id>.<field>     one attack
 *   drop.<n>.<attack>=1     takes an attack out of phase n
 *   <group>.<path>          balance: mend.heal, lantern.emberCap, progression.echo.maxStacked
 */
import { content } from '../../src/content';
import { Registry } from '../../src/core/registry';
import type { AttackDef, BossDef, ContentIndex } from '../../src/sim/contracts/content';

export type Overrides = Record<string, number>;

export function parseOverrides(text: string): Overrides {
  const out: Overrides = {};
  for (const pair of text.split(',').filter(Boolean)) {
    const [key, value] = pair.split('=');
    out[(key as string).trim()] = Number(value);
  }
  return out;
}

/** Writes into a clone; an unknown path is a typo and throws. */
function assign(root: object, path: readonly string[], value: number): void {
  let node = root as Record<string, unknown>;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string, unknown>;
  const last = path.at(-1) as string;
  if (typeof node?.[last] !== 'number') throw new Error(`override: no number at "${path.join('.')}"`);
  node[last] = value;
}

export function patched(bossId: string, set: Overrides = {}): ContentIndex {
  const entries = Object.entries(set);
  if (entries.length === 0) return content;
  const balance = structuredClone(content.balance);
  const shipped = content.bosses.get(bossId);
  const own = new Set(shipped.phases.flatMap((p) => p.attacks).concat(shipped.attacks));
  const attacks = new Map(content.attacks.all().map((a) => [a.id, { ...a }]));
  const boss: BossDef = {
    ...shipped,
    phases: shipped.phases.map((p) => ({
      ...p,
      attacks: [...p.attacks],
      mechanics: p.mechanics.map((m) => ({ ...m, cfg: { ...(m.cfg as object) } })),
    })),
  };
  // Attacks that do no damage of their own (a bell stroke, a puppet call) are neither.
  const damages = [...own].map((id) => content.attacks.get(id).damage).filter((d) => d > 0);
  const band = { light: Math.min(...damages), heavy: Math.max(...damages) };

  for (const [key, value] of entries) {
    const path = key.split('.');
    const [head, ...rest] = path as [string, ...string[]];
    if (head === 'boss') assign(boss, rest, value);
    else if (head === 'phase') (boss.phases[Number(rest[0]) - 1] as BossDef['phases'][number]).atHpFraction = value;
    else if (head === 'mech') {
      for (const phase of boss.phases) {
        for (const m of phase.mechanics) if (m.id === rest[0]) assign(m.cfg as object, rest.slice(1), value);
      }
    } else if (head === 'light' || head === 'heavy') {
      for (const id of own) {
        if (content.attacks.get(id).damage === band[head]) (attacks.get(id) as AttackDef).damage = value;
      }
    } else if (head === 'attack') assign(attacks.get(rest[0] as string) as AttackDef, rest.slice(1), value);
    else if (head === 'drop') {
      const phase = boss.phases[Number(rest[0]) - 1] as BossDef['phases'][number];
      phase.attacks = phase.attacks.filter((id) => id !== rest[1]);
    } else assign(balance, path, value);
  }

  // A phase that starts at the last point of life (Hayalî's finale) stays there under a new health.
  for (const phase of boss.phases) {
    if (phase.atHpFraction === 1 / shipped.hp) Object.assign(phase, { atHpFraction: 1 / boss.hp });
  }

  const registry = new Registry<AttackDef>('attack');
  for (const def of attacks.values()) registry.register(def);
  const bosses = new Registry<BossDef>('boss');
  for (const def of content.bosses.all()) bosses.register(def.id === bossId ? boss : def);
  return {
    ...content,
    balance,
    attacks: registry,
    bosses,
    actorDef: (id) => (bosses.has(id) ? bosses.get(id) : content.enemies.get(id)),
  };
}
