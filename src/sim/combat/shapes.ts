/** Does an attack shape, placed at an attacker, touch a circle? */
import { angleDiff, DEG2RAD, dirFromFacing, facingTo } from '../../core/angle';
import { distance, type Vec2 } from '../../core/math';
import type { AttackShape } from '../contracts/content';

export function shapeTouches(
  shape: AttackShape,
  origin: Readonly<Vec2>,
  facing: number,
  target: Readonly<Vec2>,
  radius: number,
): boolean {
  const dir = dirFromFacing(facing);
  switch (shape.kind) {
    case 'arc': {
      const d = distance(origin, target);
      if (d > shape.range + radius) return false;
      if (d <= radius) return true;
      const slack = Math.asin(radius / d);
      return Math.abs(angleDiff(facing, facingTo(origin, target))) <= (shape.angleDeg * DEG2RAD) / 2 + slack;
    }
    case 'circle': {
      const offset = shape.offset ?? 0;
      const centre = { x: origin.x + dir.x * offset, z: origin.z + dir.z * offset };
      return distance(centre, target) <= shape.radius + radius;
    }
    case 'line': {
      const x = target.x - origin.x;
      const z = target.z - origin.z;
      const along = x * dir.x + z * dir.z;
      const side = Math.abs(x * dir.z - z * dir.x);
      return along >= -radius && along <= shape.length + radius && side <= shape.width / 2 + radius;
    }
    case 'projectile':
      return false;
  }
}
