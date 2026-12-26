/** Q: preview what would go dark while held, take it on release. */
import { clone, distance, lerpVec, type Vec2 } from '../../core/math';
import type { PlayerCommand } from '../contracts/input';
import { PLAYER_ID } from '../contracts/types';
import type { AbsorbPreview } from '../contracts/view';
import type { SimWorld } from '../contracts/world';
import { abilitiesKey, handsFree, openAction, release } from './shared';

/** A candidate this close to the cursor is what the player means, even out of reach. */
const POINTED_M = 1.2;
/** Sight is tested just short of the light, so a sconce on a wall face can be reached. */
const SIGHT_SHORT_M = 0.2;

interface Candidate {
  kind: AbsorbPreview['kind'];
  id: string;
  pos: Vec2;
  embers: number;
}

function candidates(world: SimWorld): Candidate[] {
  const out: Candidate[] = [];
  for (const lamp of world.lamps) {
    const embers = lamp.def.embers ?? world.player.stats.emberPerLamp;
    if (lamp.lit) out.push({ kind: 'lamp', id: lamp.id, pos: lamp.pos, embers });
  }
  for (const pool of world.lightPools) {
    // Arrow light and thrown lanterns; burning oil and soot are not lanterns.
    // A bolt spent in a body holds no ember and cannot be taken.
    if ((pool.source === 'arrow' || pool.source === 'handlamp') && pool.embers !== 0) {
      const sieved = pool.source === 'handlamp' ? world.player.stats.handlampEmberBonus : 0;
      out.push({ kind: 'pool', id: `pool:${pool.id}`, pos: pool.pos, embers: (pool.embers ?? 1) + sieved });
    }
  }
  for (const echo of world.echoes) out.push({ kind: 'echo', id: echo.id, pos: echo.pos, embers: echo.embers });
  for (const actor of world.actors) {
    if (actor.alive && actor.absorbable) out.push({ kind: 'actor', id: `actor:${actor.id}`, pos: actor.pos, embers: 1 });
  }
  return out;
}

function reach(world: SimWorld, pos: Vec2): { inRange: boolean; sight: boolean } {
  const { player } = world;
  const d = distance(player.pos, pos);
  const near = d > SIGHT_SHORT_M ? lerpVec(player.pos, pos, 1 - SIGHT_SHORT_M / d) : player.pos;
  return { inRange: d <= player.stats.absorbRange, sight: world.lineOfSight(player.pos, near) };
}

function choose(world: SimWorld, aim: Vec2): Candidate | null {
  const nearest = (list: Candidate[]) =>
    list.reduce<Candidate | null>((best, c) => (!best || distance(c.pos, aim) < distance(best.pos, aim) ? c : best), null);
  const all = candidates(world);
  const pointed = nearest(all);
  if (pointed && distance(pointed.pos, aim) <= POINTED_M) return pointed;
  const valid = all.filter((c) => {
    const r = reach(world, c.pos);
    return r.inRange && r.sight;
  });
  return nearest(valid) ?? pointed;
}

function preview(world: SimWorld, target: Candidate): AbsorbPreview {
  const { inRange, sight } = reach(world, target.pos);
  const lamp = target.kind === 'lamp';
  const response = lamp ? world.services.alert.lampResponders(world, target.id) : { actorIds: [], step: 0 };
  return {
    kind: target.kind,
    lampId: target.id,
    lampPos: clone(target.pos),
    inRange,
    hasLineOfSight: sight,
    emberGain: Math.max(0, Math.min(target.embers, world.player.emberCap - world.player.embers)),
    cells: lamp ? world.services.light.footprint(target.id) : [],
    responders: response.actorIds,
    alarmStep: response.step,
  };
}

function take(world: SimWorld, shown: AbsorbPreview): void {
  const player = world.player;
  const { kind, lampId: id, emberGain } = shown;
  if (kind === 'lamp') {
    if (!world.snuffLamp(id, PLAYER_ID)) return;
    const lamp = world.lamp(id);
    if (lamp && player.stats.traits.includes('dry-wick')) lamp.relightMs = world.balance.perception.ai.dryWickRelightMs;
  } else if (kind === 'pool') {
    const index = world.lightPools.findIndex((p) => `pool:${p.id}` === id);
    if (index < 0) return;
    world.lightPools.splice(index, 1);
  } else if (kind === 'echo') {
    const index = world.echoes.findIndex((e) => e.id === id);
    const echo = world.echoes[index];
    if (!echo) return;
    world.echoes.splice(index, 1);
    // Charges from echoes may go past the rest maximum, up to the echo stack.
    const cap = player.mendChargesMax + world.balance.progression.echo.maxStacked;
    const mendCharges = echo.mendCharges + player.stats.echoMendBonus;
    player.mendCharges = Math.min(cap, player.mendCharges + mendCharges);
    world.emit('echo:claimed', { echoId: id, pos: clone(echo.pos), embers: echo.embers, mendCharges });
  } else {
    const actor = world.actors.find((a) => `actor:${a.id}` === id);
    if (!actor?.absorbable) return;
    actor.absorbable = false;
    actor.burning = false;
    world.emit('actor:extinguished', { actorId: actor.id, pos: clone(actor.pos) });
  }
  // A full lantern still puts the light out; it just gains nothing.
  player.embers = Math.min(player.emberCap, player.embers + emberGain);
  world.emit('ability:absorbed', { kind, pos: clone(shown.lampPos), emberGain });
}

export function updateAbsorb(world: SimWorld, cmd: PlayerCommand): void {
  const player = world.player;
  const held = world.state.get(abilitiesKey).absorb;
  if (held.action && player.action !== held.action) {
    held.action = null;
    // A blow ends the preview until the key comes up; a shadow step only interrupts it.
    held.blocked = cmd.absorb && player.action?.id === 'hurt';
    world.absorbPreview = null;
  }
  if (cmd.cancel && held.action) {
    held.blocked = true;
    world.absorbPreview = null;
    release(world, held);
  }

  if (!cmd.absorb) {
    const shown = world.absorbPreview;
    if (held.action && shown?.inRange && shown.hasLineOfSight) take(world, shown);
    held.blocked = false;
    world.absorbPreview = null;
    release(world, held);
    return;
  }
  if (held.blocked || !handsFree(world)) return;
  const target = choose(world, cmd.aim);
  world.absorbPreview = target ? preview(world, target) : null;
  if (!target) return release(world, held);
  held.action ??= openAction('absorb', 0);
  player.action = held.action;
}
