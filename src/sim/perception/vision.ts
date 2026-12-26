/** Sight and contact: what an enemy gets from the player this instant. */
import { inCone } from '../../core/angle';
import { closestPointOnRect, segmentIntersectsRect } from '../../core/geometry';
import { distance, lerp, type Vec2 } from '../../core/math';
import type { PerceptionBalance } from '../contracts/balance';
import type { ActorState } from '../contracts/state';
import type { DetectionCause } from '../contracts/view';
import type { SimWorld } from '../contracts/world';
import { sightThrough } from '../world/screens';

export interface Sight {
  /** Suspicion per second; 0 means not perceived. */
  rate: number;
  cap: number;
  cause: DetectionCause;
}

const NONE: Sight = { rate: 0, cap: 1, cause: 'distance' };
/** A body moving faster than this is noticed on contact even from behind. */
const MOVING = 0.2;

export function distanceMultiplier(b: PerceptionBalance, d: number, focusRange: number): number {
  if (d <= b.nearM) return b.nearMultiplier;
  if (d <= b.fillReferenceM) return lerp(b.nearMultiplier, 1, (d - b.nearM) / (b.fillReferenceM - b.nearM));
  return lerp(1, b.farMultiplier, Math.min(1, (d - b.fillReferenceM) / (focusRange - b.fillReferenceM)));
}

/** A low blocker on the sight line, close to the player, hides a sneaking player. */
export function behindLowCover(world: SimWorld, from: Readonly<Vec2>, player: Readonly<Vec2>, reach: number): boolean {
  return world.level.blockers.some(
    (bl) =>
      bl.height === 'low' &&
      distance(closestPointOnRect(bl.rect, player), player) <= reach &&
      segmentIntersectsRect(from, player, bl.rect),
  );
}

export function look(world: SimWorld, actor: ActorState): Sight {
  const player = world.player;
  if (!player.alive) return NONE;
  const b = world.balance.perception;
  const vision = actor.def.vision;
  const d = distance(actor.pos, player.pos);
  const contactRange = b.darkContactRange;
  if (d > Math.max(vision.focusRange, vision.peripheralRange, contactRange)) return NONE;
  // Lantern law: a calm watchman takes a walking full lantern afar for one of the lamplighters.
  const calm = actor.awareness !== 'searching' && actor.awareness !== 'startled' && actor.awareness !== 'alerted';
  if (world.curfew?.passing && calm && !actor.isBoss && d > b.curfew.safeM) return NONE;
  if (player.sneaking && behindLowCover(world, actor.pos, player.pos, b.lowCoverReach)) return NONE;
  if (!world.lineOfSight(actor.pos, player.pos)) return NONE;
  const latticeM = world.balance.perception.screen.latticeSightM;
  const screened = sightThrough(world.screens, actor.pos, player.pos, player.band, latticeM);
  if (screened === 'blocked') return NONE;

  const alerted = actor.awareness === 'alerted' || actor.awareness === 'startled';
  const inFront = inCone(actor.pos, actor.facing, vision.peripheralDeg, player.pos);
  const stance = player.sneaking ? player.stats.sneakDetectionMultiplier : 1;
  const edge = actor.awareness === 'searching' ? b.searchingFill : actor.awareness === 'uneasy' ? b.uneasyFill : 1;

  let rate = 0;
  let cap = 1;
  let cause: DetectionCause = 'distance';
  if (player.band > 0) {
    const base = 1000 / (player.band === 2 ? b.fillMsLit : b.fillMsTwilight);
    const lantern = player.lanternExposed && world.light.bandAt(player.pos) === 0;
    cause = player.band === 2 || lantern || d > b.fillReferenceM ? 'light' : 'distance';
    if (d <= vision.focusRange && inCone(actor.pos, actor.facing, vision.focusDeg, player.pos)) {
      rate = base * distanceMultiplier(b, d, vision.focusRange);
    } else if ((inFront || alerted) && d <= vision.peripheralRange) {
      // An enemy already fighting keeps track of a lit player circling it.
      rate = base * distanceMultiplier(b, d, vision.focusRange) * b.peripheralRate;
      cap = alerted ? 1 : b.peripheralCap;
    }
  }
  // Touch range: in front, or anywhere if the player is not creeping (or the enemy is already fighting).
  const careless = !player.sneaking && Math.hypot(player.velocity.x, player.velocity.z) > MOVING;
  if (d <= contactRange && (inFront || careless || alerted)) {
    const contact = 1000 / b.contactFillMs;
    if (contact >= rate) {
      rate = contact;
      cap = 1;
      cause = 'contact';
    }
  }
  if (screened === 'shadow') cause = 'shadow';
  return rate > 0 ? { rate: (rate * stance * edge) / world.modifiers.detectionTime, cap, cause } : NONE;
}
