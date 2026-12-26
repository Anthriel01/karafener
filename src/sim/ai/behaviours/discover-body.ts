/** A calm enemy that sees a fallen one raises the others and starts searching there. */
import { inCone } from '../../../core/angle';
import { distance } from '../../../core/math';
import type { AiContext, Behaviour } from '../../contracts/behaviour';
import { sensesKey, setAwareness, setInterest } from '../../contracts/senses';
import type { ActorState } from '../../contracts/state';
import { TICK_RATE } from '../../contracts/types';
import { sightThrough } from '../../world/screens';
import { squadKey } from '../state';

function visibleBody(ctx: AiContext): ActorState | undefined {
  const { self, world, def } = ctx;
  const squad = world.state.get(squadKey);
  const b = world.balance.perception;
  return world.actors.find((body) => {
    if (body.alive || body.bodyHidden || squad.foundBodies.has(body.id)) return false;
    const d = distance(self.pos, body.pos);
    const lit = world.light.bandAt(body.pos) > 0;
    const range = lit ? def.vision.focusRange : b.darkContactRange;
    const cone = d <= def.vision.peripheralRange ? def.vision.peripheralDeg : def.vision.focusDeg;
    if (d > range || !inCone(self.pos, self.facing, cone, body.pos) || !world.lineOfSight(self.pos, body.pos)) return false;
    const band = world.light.bandAt(body.pos);
    return sightThrough(world.screens, self.pos, body.pos, band, b.screen.latticeSightM) !== 'blocked';
  });
}

const discoverBody: Behaviour = {
  id: 'discover-body',
  canRun(ctx) {
    const awareness = ctx.self.awareness;
    if (awareness === 'alerted' || awareness === 'startled') return false;
    const period = Math.round(TICK_RATE / ctx.world.balance.perception.updateHz);
    return (ctx.world.tick + ctx.self.id) % period === 0 && visibleBody(ctx) !== undefined;
  },
  tick(ctx) {
    const { self, world } = ctx;
    const body = visibleBody(ctx);
    if (!body) return;
    world.state.get(squadKey).foundBodies.add(body.id);
    const senses = self.state.get(sensesKey);
    self.lastKnown = { x: body.pos.x, z: body.pos.z };
    setInterest(senses, body.pos);
    self.suspicion = Math.max(self.suspicion, 0.6);
    senses.msSinceStimulus = 0;
    setAwareness(world, self, 'searching');
    senses.stateMs = 0;
    world.emit('alarm:shout', {
      actorId: self.id,
      pos: { x: self.pos.x, z: self.pos.z },
      radius: world.balance.perception.shoutRadius,
    });
  },
};

export default discoverBody;
