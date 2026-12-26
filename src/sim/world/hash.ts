/** FNV-1a digest of the gameplay state, for determinism and replay tests. */
import type { SimWorld } from '../contracts/world';

export function hashWorld(world: SimWorld): string {
  const parts: (string | number | boolean)[] = [world.tick, world.rng.state()];
  const num = (...values: number[]) => {
    for (const v of values) parts.push(Math.round(v * 1e4));
  };
  const p = world.player;
  num(p.pos.x, p.pos.z, p.facing, p.hp, p.embers, p.stamina, p.mendCharges, p.xp, p.level);
  parts.push(p.alive, p.sneaking, p.band, p.action?.id ?? '-', p.upgrades.join(','));
  for (const a of world.actors) {
    num(a.id, a.pos.x, a.pos.z, a.facing, a.hp, a.suspicion, a.phase);
    parts.push(a.alive, a.awareness, a.action?.id ?? '-');
  }
  for (const l of world.lamps) parts.push(l.id, l.lit, l.wicks, Math.round(l.relightProgress * 1e4));
  for (const q of world.projectiles) num(q.id, q.pos.x, q.pos.z);
  for (const s of world.lightPools) num(s.id, s.pos.x, s.pos.z, s.ttlMs);
  for (const e of world.echoes) parts.push(e.id);

  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
