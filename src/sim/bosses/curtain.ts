/** What the stage mechanics share about the cloth: where its ends are and which side is which. */
import { clamp, type Vec2 } from '../../core/math';
import { curtainLine, sideOf } from '../contracts/stage';
import type { SimWorld } from '../contracts/world';

/** Kept off the very ends of the cloth. */
const EDGE_M = 0.6;

export function curtainOf(world: SimWorld) {
  const line = curtainLine(world);
  if (!line) return null;
  const along = line.axis === 'z' ? 'x' : 'z';
  const rects = world.screens.filter((s) => s.kind === 'perde').map((s) => s.rect);
  const from = Math.min(...rects.map((r) => r[along]));
  const to = Math.max(...rects.map((r) => r[along] + (along === 'x' ? r.w : r.d)));

  /** A point on `side` of the line, `off` metres from it, level with `p` but never past the cloth. */
  const spot = (side: number, p: Readonly<Vec2>, off: number): Vec2 => {
    const at = clamp(p[along], from + EDGE_M, to - EDGE_M);
    const across = line.at + side * off;
    return line.axis === 'z' ? { x: at, z: across } : { x: across, z: at };
  };

  /** Where a body can get through: past either end, or where the cloth is torn. */
  const ways = (): Vec2[] => {
    const at = (value: number): Vec2 => (line.axis === 'z' ? { x: value, z: line.at } : { x: line.at, z: value });
    const torn = world.screens
      .filter((s) => s.kind === 'perde' && s.torn)
      .map((s) => at(s.rect[along] + (along === 'x' ? s.rect.w : s.rect.d) / 2));
    return [at(from - EDGE_M), at(to + EDGE_M), ...torn];
  };

  return { line, along: along as 'x' | 'z', from, to, spot, ways, side: (p: Readonly<Vec2>) => sideOf(line, p) };
}
