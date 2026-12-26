/** Level tempo: which player level the content pays for at each room, from the XP rules alone. */
import { content } from '../../src/content';
import type { ContentIndex } from '../../src/sim/contracts/content';
import { MAX_LEVEL } from '../../src/sim/contracts/profile';
import { xpToNext } from '../../src/sim/progression';

/** V1-V3-CONTENT §1; the refuge is visited twice. */
export const FLOW: readonly string[] = [
  'gumruk-sokak',
  'gumruk-avlu',
  'gumruk-esik',
  'yaghane',
  'siginak',
  'tuz-rampa',
  'tuz-setler',
  'tuz-ambar',
  'gumruk-vardiya',
  'dokum-avlu',
  'dokum-oluk',
  'dokum-potahane',
  'canhane',
  'siginak',
  'saray-bahce',
  'saray-atolye',
  'perde-sahnesi',
];

export interface PaceRow {
  level: string;
  boss: boolean;
  /** Player level on entering: slipping past everything but touching nothing / taking everything. */
  enter: [number, number];
  /** Total XP after leaving the room, same two players. */
  xp: [number, number];
}

function levelAt(total: number, index: ContentIndex): number {
  let level = 1;
  let rest = total;
  while (level < MAX_LEVEL && rest >= xpToNext(level, index.balance.progression)) {
    rest -= xpToNext(level, index.balance.progression);
    level++;
  }
  return level;
}

export function pacing(index: ContentIndex = content): PaceRow[] {
  const { rewards, roomXp } = index.balance.progression;
  const paid = new Set<string>();
  const total: [number, number] = [0, 0];
  const rows: PaceRow[] = [];
  for (const id of FLOW) {
    if (!index.levels.has(id)) continue;
    const level = index.levels.get(id);
    const enter: [number, number] = [levelAt(total[0], index), levelAt(total[1], index)];
    if (!paid.has(id)) {
      const room = roomXp[id] ?? rewards.room;
      const enemies = level.spawns.reduce((sum, s) => sum + index.actorDef(s.def).xp, 0);
      const extras = level.lamps.length * rewards.lamp + (level.secrets?.length ?? 0) * rewards.secret;
      total[0] += room + enemies;
      total[1] += room + enemies + extras;
      paid.add(id);
    }
    const boss = level.spawns.some((s) => index.bosses.has(s.def));
    rows.push({ level: id, boss, enter, xp: [total[0], total[1]] });
  }
  return rows;
}
