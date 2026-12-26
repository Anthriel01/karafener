/**
 * FNV-1a digest of the gameplay state, for determinism and replay tests. It walks everything that can
 * steer a later tick, the modules' private state included, so nothing has to be listed by hand.
 */
import { StateBag } from '../../core/stateBag';
import type { SimWorld } from '../contracts/world';

/** Writes `value` as text. Numbers are rounded, object keys sorted, content definitions named by id. */
function write(value: unknown, out: string[], open: Set<object>): void {
  if (typeof value === 'number') return void out.push(`${Math.round(value * 1e4)},`);
  if (typeof value !== 'object' || value === null) return void out.push(`${String(value)},`);
  if (open.has(value)) return void out.push('^,');
  open.add(value);
  out.push('[');
  if (value instanceof StateBag) {
    for (const { key, value: held } of value.entries()) {
      const now: string[] = [];
      const fresh: string[] = [];
      write(held, now, open);
      write(key.create(), fresh, open);
      // State that was only ever read is the same as state that was never touched.
      if (now.join('') !== fresh.join('')) out.push(key.id, ':', ...now);
    }
  } else if (value instanceof Map || value instanceof Set || Array.isArray(value)) {
    for (const item of value) write(item, out, open);
  } else {
    for (const name of Object.keys(value).sort()) {
      const field = (value as Record<string, unknown>)[name];
      if (field === undefined || typeof field === 'function') continue;
      out.push(name, ':');
      write(name === 'def' ? (field as { id: string }).id : field, out, open);
    }
  }
  out.push(']');
  open.delete(value);
}

export function hashWorld(world: SimWorld): string {
  const parts: string[] = [];
  const { tick, player, actors, lamps, projectiles, lightPools, echoes, screens, state, absorbPreview, detection } = world;
  write(
    [tick, world.rng.state(), world.issuedIds, player, actors, lamps, projectiles, lightPools, echoes, screens, state],
    parts,
    new Set(),
  );
  write([absorbPreview, detection, world.curfew, world.modifiers], parts, new Set());

  let h = 0x811c9dc5;
  const mix = (code: number) => {
    h = Math.imul(h ^ code, 0x01000193);
  };
  const text = parts.join('');
  for (let i = 0; i < text.length; i++) mix(text.charCodeAt(i));
  for (const value of world.light.intensity) mix(Math.round(value * 1e4));
  return (h >>> 0).toString(16).padStart(8, '0');
}
