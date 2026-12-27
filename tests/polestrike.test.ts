/** Kandilci's pole: each attack must announce itself with a silhouette of its own. */
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { createPuppet, loadSkeleton, type Skeleton } from './helpers/animRig';

const FRAME = 1000 / 60;
const ATTACKS = ['kandilci-sweep', 'kandilci-thrust', 'kandilci-whip-lead', 'kandilci-whip', 'kandilci-ember', 'kandilci-scan'];
/** Lantern end of the pole in the hand slot's frame, model units. */
const LANTERN_END = 1.3;

let skeleton: Skeleton;
beforeAll(async () => {
  skeleton = await loadSkeleton();
});

/** Lantern end (metres, body frame) late in the windup, and once the blow has landed. */
function poses(id: string, hand = 'handslotr', along = LANTERN_END): { wound: Vector3; hit: Vector3 } {
  const puppet = createPuppet(skeleton, 'kandilci');
  const def = content.attacks.get(id);
  const durations = { windup: def.windupMs, active: def.activeMs, recover: def.recoverMs };
  const action = { id, phase: 'windup' as const, elapsedMs: 0, durations };
  const slot = puppet.view.model.getObjectByName(hand)!;
  const body = {
    id: 1, pos: { x: 0, z: 0 }, prevPos: { x: 0, z: 0 }, height: 0, facing: 0, velocity: { x: 0, z: 0 },
    radius: 0.6, hp: 1, maxHp: 1, alive: true, action: null as typeof action | null, sneaking: false, hitstopMs: 0, band: 2 as const,
  };
  const at = (ms: number): Vector3 => {
    body.action = action;
    while (action.elapsedMs < ms) {
      action.elapsedMs = Math.min(ms, action.elapsedMs + FRAME);
      puppet.motion.step(puppet.view, body, def.shape.kind, 1, FRAME, 60, null);
    }
    puppet.view.root.updateWorldMatrix(true, true);
    return slot.localToWorld(new Vector3(0, along, 0));
  };
  return { wound: at(def.windupMs * 0.7), hit: at(def.windupMs + def.activeMs) };
}

describe('lamp pole', () => {
  it('winds up differently for every attack', () => {
    const wound = ATTACKS.map((id) => poses(id).wound);
    for (let i = 0; i < ATTACKS.length; i++) {
      for (let j = i + 1; j < ATTACKS.length; j++) {
        expect(wound[i]!.distanceTo(wound[j]!), `${ATTACKS[i]} / ${ATTACKS[j]}`).toBeGreaterThan(0.45);
      }
    }
  });

  it('travels far between the telegraph and the blow', () => {
    for (const id of ATTACKS) {
      const { wound, hit } = poses(id);
      expect(wound.distanceTo(hit), id).toBeGreaterThan(0.6);
    }
  });
});

/** The throwing hand late in the windup of each of the two throws. */
describe('the two throws', () => {
  it('takes the lantern over the shoulder and slings the oil from the knee', () => {
    const hand = (id: string): Vector3 => poses(id, 'handslotl', 0).wound;
    const lantern = hand('kandilci-lantern');
    const oil = hand('kandilci-oil');
    expect(lantern.y - oil.y).toBeGreaterThan(0.9);
  });
});
