import { describe, expect, it } from 'vitest';
import { createRig, guardAhead, PLAYER_START, ticks, type Rig, type RigOptions } from './helpers/rig';

const armed = (options: RigOptions = {}) => {
  const rig = createRig(options);
  rig.player.embers = 2;
  return rig;
};

/** Holds the bow for `ms`, lets go and lets the arrow fly. */
function shoot(rig: Rig, ms: number, fly = 60): void {
  rig.run(ticks(ms), { shoot: true });
  rig.run(fly);
}

describe('ember arrow', () => {
  it('draws from 25 to 60 over one second', () => {
    for (const [ms, damage] of [[1000, 60], [500, 42.5], [2000, 60]] as const) {
      const rig = armed({ level: { spawns: [guardAhead(4)] } });
      rig.actor().awareness = 'alerted';
      shoot(rig, ms);
      expect(rig.of('hit')[0]?.damage, `${ms} ms`).toBeCloseTo(damage, 0);
      expect(rig.player.embers).toBe(1);
    }
  });

  it('is put back by a tap or by X, keeping the ember', () => {
    const tap = armed();
    tap.run(3, { shoot: true });
    tap.run(10);
    expect(tap.of('arrow:fired')).toHaveLength(0);
    const cancel = armed();
    cancel.run(30, { shoot: true });
    cancel.step({ shoot: true, cancel: true });
    cancel.run(10, { shoot: true });
    cancel.run(10);
    expect(cancel.of('arrow:fired')).toHaveLength(0);
    expect(cancel.player.embers).toBe(2);
    expect(cancel.player.drawFraction).toBe(0);
  });

  it('leaves 6 s of light and a noise where it lands, and can be taken back', () => {
    const rig = armed();
    shoot(rig, 1000, 70);
    const [arrow] = rig.world.projectiles;
    expect(arrow?.stuck).toBe(true);
    const pool = rig.world.lightPools[0]!;
    expect(pool).toMatchObject({ source: 'arrow', radius: 2.5, totalMs: 6000 });
    expect(rig.of('noise').some((n) => n.kind === 'arrow' && n.radius === 6)).toBe(true);

    // Walk up to it and absorb.
    rig.player.pos = { x: pool.pos.x, z: pool.pos.z - 2 };
    rig.run(2, { absorb: true, aim: pool.pos });
    expect(rig.world.absorbPreview).toMatchObject({ kind: 'pool', inRange: true, emberGain: 1 });
    rig.step({ aim: pool.pos });
    expect(rig.player.embers).toBe(2);
    expect(rig.world.lightPools).toHaveLength(0);
    rig.step();
    expect(rig.world.projectiles).toHaveLength(0);
  });

  it('burns out on its own', () => {
    const rig = armed();
    shoot(rig, 1000, ticks(7000));
    expect(rig.world.projectiles).toHaveLength(0);
    expect(rig.world.lightPools).toHaveLength(0);
  });

  it('puts its light on the enemy it hits, and the light follows', () => {
    const rig = armed({ level: { spawns: [guardAhead(4)] } });
    rig.actor().awareness = 'alerted';
    shoot(rig, 1000, 30);
    expect(rig.world.projectiles).toHaveLength(0);
    rig.actor().pos = { x: 15, z: 15 };
    rig.step();
    expect(rig.world.lightPools[0]?.pos).toEqual({ x: 15, z: 15 });
  });

  it('is stopped by a high wall and flies over low cover', () => {
    for (const [height, z] of [['high', 2], ['low', 14]] as const) {
      const rig = armed({ level: { blockers: [{ rect: { x: 8, z: 12, w: 4, d: 0.5 }, height }] } });
      shoot(rig, 1000, 70);
      const landed = rig.of('arrow:landed')[0]!.pos.z - PLAYER_START.z;
      expect(landed, height).toBeCloseTo(z, 1);
    }
  });
});

describe('enemy bolt', () => {
  const aimedAt = () => {
    const rig = createRig({ level: { spawns: [guardAhead(8)] } });
    rig.actor().awareness = 'alerted';
    rig.actor().intent.attack = 'crossbow-shot';
    return rig;
  };

  it('looses after 900 ms and hits for 25', () => {
    const rig = aimedAt();
    rig.run(ticks(900));
    expect(rig.of('arrow:fired')).toHaveLength(0);
    rig.run(1);
    expect(rig.of('arrow:fired')[0]?.defId).toBe('crossbow-bolt');
    rig.run(60);
    expect(rig.player.hp).toBe(75);
    expect(rig.world.lightPools).toHaveLength(0);
  });

  it('follows the player, then locks for the last 250 ms', () => {
    const rig = aimedAt();
    rig.run(ticks(500));
    rig.player.pos = { x: 13, z: 10 };
    rig.run(ticks(100));
    const tracked = rig.actor().facing;
    expect(tracked).not.toBeCloseTo(Math.PI);
    rig.run(ticks(100));
    rig.player.pos = { x: 6, z: 10 };
    rig.run(90);
    expect(rig.of('arrow:fired')[0]?.facing).not.toBeCloseTo(Math.PI, 1);
    expect(rig.player.hp).toBe(100);
  });
});
