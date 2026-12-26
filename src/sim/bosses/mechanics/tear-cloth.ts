/** The second act opens with the middle of the curtain tearing: one can pass through there now. */
import { distance } from '../../../core/math';
import type { BossMechanic } from '../../contracts/behaviour';
import { curtainOf } from '../curtain';

const tearCloth: BossMechanic = {
  id: 'tear-cloth',
  enter(ctx) {
    const { self, world } = ctx;
    const curtain = curtainOf(world);
    if (!curtain) return;
    const middle = curtain.spot(1, { x: (curtain.from + curtain.to) / 2, z: (curtain.from + curtain.to) / 2 }, 0);
    const centre = (r: { x: number; z: number; w: number; d: number }) => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
    const [cloth] = world.screens
      .filter((s) => s.kind === 'perde' && !s.torn)
      .sort((a, b) => distance(centre(a.rect), middle) - distance(centre(b.rect), middle));
    if (cloth) world.tearScreen(cloth.id, self.id);
  },
  tick() {},
};

export default tearCloth;
