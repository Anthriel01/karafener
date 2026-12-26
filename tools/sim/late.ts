/**
 * Çancı and Hayalî against the bots: `npx vite-node tools/sim/late.ts [canci|hayali] [players] [all|average|…] [damage×] [hp×]`.
 * Single-threaded; the same careers as Kandilci's (attempts until a first win, memory carried over).
 */
import { createRng } from '../../src/core/rng';
import { content } from '../../src/content';
import { balance } from '../../src/content/balance';
import { createSimulation } from '../../src/sim';
import type { PlayerProfile } from '../../src/sim/contracts/profile';
import { PLAYER_ID, TICK_RATE } from '../../src/sim/contracts/types';
import { createProfile } from '../../src/sim/progression';
import { randomBuild } from './builds';
import { CanciBot } from './canciBot';
import { MAX_ATTEMPTS, type Career } from './career';
import type { Attempt } from './fight';
import { HayaliBot } from './hayaliBot';
import { createMemory, PROFILES, type Memory, type ProfileId } from './mind';
import { summarise } from './stats';

const ROOMS = {
  canci: { level: 'canhane', Bot: CanciBot, entry: 8 },
  hayali: { level: 'perde-sahnesi', Bot: HayaliBot, entry: 10 },
} as const;
type Room = keyof typeof ROOMS;

const bump = (bag: Record<string, number>, key: string, by = 1): void => void (bag[key] = (bag[key] ?? 0) + by);

export function lateFight(
  room: Room,
  memory: Memory,
  profile: PlayerProfile,
  seed: number,
  maxSeconds = 360,
): Attempt & { profile: PlayerProfile } {
  const { level: levelId, Bot } = ROOMS[room];
  const level = content.levels.get(levelId);
  const sim = createSimulation({ level, seed, profile, content });
  const bot = new Bot(level, content, memory, seed ^ 0x0b07);
  const view = sim.view;
  const boss = view.actors.find((a) => a.isBoss);
  if (!boss) throw new Error(`${levelId} has no boss`);
  const out: Attempt = {
    won: false,
    seconds: 0,
    hits: {},
    damage: {},
    thrown: {},
    mends: 0,
    echoes: 0,
    phase: 0,
    bossHp: 0,
    dealt: { dagger: 0, arrow: 0 },
    timedOut: false,
  };
  let tick = 0;
  for (; tick < maxSeconds * TICK_RATE && boss.alive && view.player.alive; tick++) {
    sim.step(bot.step(view));
    const events = sim.drainEvents();
    bot.hear(events, view);
    for (const event of events) {
      if (event.type === 'attack:started' && event.actorId === boss.id) bump(out.thrown, event.attackId);
      else if (event.type === 'mend:done') out.mends++;
      else if (event.type === 'echo:claimed') out.echoes++;
      else if (event.type === 'boss:phase') out.phase = event.phase;
      else if (event.type !== 'hit') continue;
      else if (event.targetId === PLAYER_ID) {
        bump(out.hits, event.attackId);
        bump(out.damage, event.attackId, event.damage);
      } else if (event.targetId === boss.id && event.sourceId === PLAYER_ID) {
        out.dealt[event.attackId.startsWith('dagger') ? 'dagger' : 'arrow'] += event.damage;
      }
    }
  }
  out.won = !boss.alive;
  out.timedOut = boss.alive && view.player.alive;
  out.seconds = tick / TICK_RATE;
  out.bossHp = boss.hp;
  return { ...out, profile: sim.snapshotProfile() };
}

function career(room: Room, profileId: ProfileId, seed: number): Career {
  const memory = createMemory(PROFILES[profileId], seed);
  const seeds = createRng(seed);
  const rng = createRng(seed ^ 0xb111d);
  const level = ROOMS[room].entry + (rng.next() < 0.5 ? 0 : 1);
  let profile: PlayerProfile = { ...createProfile(), level, upgrades: randomBuild(rng, level) };
  const attempts: Attempt[] = [];
  while (attempts.length < MAX_ATTEMPTS) {
    const { profile: after, ...attempt } = lateFight(room, memory, profile, seeds.int(1_000_000_000));
    attempts.push(attempt);
    if (attempt.won) return { attempts, needed: attempts.length };
    profile = after;
  }
  return { attempts, needed: MAX_ATTEMPTS + 1 };
}

/** What-if runs without touching content: multiplies the boss's damage and health. */
function scale(room: Room, damage: number, hp: number): void {
  for (const attack of content.attacks.all()) {
    if (attack.id.startsWith(room)) Object.assign(attack, { damage: Math.round(attack.damage * damage) });
  }
  const def = content.bosses.get(room);
  Object.assign(def, { hp: Math.round(def.hp * hp) });
  for (const phase of def.phases) {
    const stolen = phase.mechanics.find((m) => m.id === 'stolen-shadow');
    const cfg = stolen?.cfg as { damage: number } | undefined;
    // The same cfg object is shared between phases of one delay only, so each is scaled once.
    if (cfg) cfg.damage = Math.round(balance.late.hayali.shadowDamage * damage);
    if (phase.attacks.length === 0) Object.assign(phase, { atHpFraction: 1 / def.hp });
  }
}

const [room = 'canci', players = '20', only = 'all', damage = '1', hp = '1'] = process.argv
  .slice(2)
  .filter((a) => a !== '--');
if (damage !== '1' || hp !== '1') scale(room as Room, Number(damage), Number(hp));
const profiles: ProfileId[] = only === 'all' ? ['novice', 'average', 'expert'] : [only as ProfileId];
for (const id of profiles) {
  const careers = Array.from({ length: Number(players) }, (_, i) => career(room as Room, id, 1000 + i));
  const s = summarise(careers);
  const attempts = careers.flatMap((c) => c.attempts);
  const phases = [0, 1, 2, 3].map((p) => attempts.filter((a) => !a.won && a.phase === p).length);
  const percent = (x: number) => `${Math.round(x * 1000) / 10}%`;
  console.log(
    `${room} ${id} N=${s.players}: first ${percent(s.firstTry)} median ${s.median} 3-5 ${percent(s.in3to5)} ` +
      `>8 ${percent(s.above8)} >12 ${percent(s.above12)} win ${s.length.map(Math.round).join('/')} s ` +
      `timeouts ${percent(s.timeouts)} hit ${percent(s.hitRate)} mends ${s.mends.toFixed(1)} losses by phase ${phases}`,
  );
  console.log(
    '  damage taken: ' +
      Object.entries(s.damageBy)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${percent(v)}`)
        .join(', '),
  );
}
