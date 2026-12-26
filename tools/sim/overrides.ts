/** Numbers patched over the shipped content, for tuning sweeps: `--set hp=1400,mends=5`. */
import { content } from '../../src/content';
import { Registry } from '../../src/core/registry';
import type { AttackDef, BossDef, ContentIndex } from '../../src/sim/contracts/content';

export interface Overrides {
  mends?: number;
  heal?: number;
  light?: number;
  heavy?: number;
  hp?: number;
  arrow?: number;
  lit?: number;
  gap?: number;
  relight?: number;
  /** Death shadows: how many stack, and the mends and embers each gives. */
  stack?: number;
  shadowMend?: number;
  shadowEmber?: number;
  /** Phase 2 and 3 thresholds as hp fractions. */
  p2?: number;
  p3?: number;
  /** 0 takes the ember ring out of phase 1. */
  ember1?: number;
}

export function parseOverrides(text: string): Overrides {
  const out: Record<string, number> = {};
  for (const pair of text.split(',').filter(Boolean)) {
    const [key, value] = pair.split('=');
    out[key as string] = Number(value);
  }
  return out as Overrides;
}

export function patched(o: Overrides = {}): ContentIndex {
  if (Object.keys(o).length === 0) return content;
  const shipped = content.balance;
  const echo = { ...shipped.progression.echo };
  const balance = { ...shipped, mend: { ...shipped.mend }, progression: { ...shipped.progression, echo } };
  if (o.stack !== undefined) echo.maxStacked = o.stack;
  if (o.shadowMend !== undefined) echo.bossMendCharges = o.shadowMend;
  if (o.shadowEmber !== undefined) echo.embers = o.shadowEmber;
  if (o.mends !== undefined) balance.mend.chargesPerRest = o.mends;
  if (o.heal !== undefined) balance.mend.heal = o.heal;

  const attacks = new Registry<AttackDef>('attack');
  const light = shipped.boss.kandilci.lightDamage;
  for (const def of content.attacks.all()) {
    const boss = def.id.startsWith('kandilci');
    const damage = boss ? (def.damage === light ? (o.light ?? def.damage) : (o.heavy ?? def.damage)) : def.damage;
    attacks.register({ ...def, damage });
  }

  const bosses = new Registry<BossDef>('boss');
  for (const def of content.bosses.all()) {
    bosses.register({
      ...def,
      hp: o.hp ?? def.hp,
      projectileDamageMultiplier: o.arrow ?? def.projectileDamageMultiplier,
      litDamageMultiplier: o.lit ?? def.litDamageMultiplier,
      attackGapMs: o.gap ?? def.attackGapMs,
      phases: def.phases.map((phase, i) => ({
        ...phase,
        atHpFraction: (i === 1 ? o.p2 : i === 2 ? o.p3 : undefined) ?? phase.atHpFraction,
        attacks: i === 0 && o.ember1 === 0 ? phase.attacks.filter((id) => id !== 'kandilci-ember') : phase.attacks,
        mechanics: phase.mechanics.map((m) =>
          m.id === 'relight-arena' && o.relight !== undefined
            ? { ...m, cfg: { ...(m.cfg as object), minIntervalMs: o.relight } }
            : m,
        ),
      })),
    });
  }
  return {
    ...content,
    balance,
    attacks,
    bosses,
    actorDef: (id) => (bosses.has(id) ? bosses.get(id) : content.enemies.get(id)),
  };
}
