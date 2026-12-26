/** Shadow step: a short invulnerable burst, longer out of the dark. */
import { dirFromFacing } from '../../core/angle';
import { add, clone, length, normalize, scale } from '../../core/math';
import type { PlayerCommand } from '../contracts/input';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { abilitiesKey, openAction } from './shared';

const EPS = 1e-6;

function canDash(world: SimWorld): boolean {
  const player = world.player;
  if (player.hitstopMs > 0 || player.stamina < player.stats.dashStaminaCost) return false;
  const { action } = player;
  if (action === null || ['draw', 'mend', 'absorb'].includes(action.id)) return true;
  // Only the recovery of some attacks can be cut.
  const attack = world.content.attacks.has(action.id) ? world.content.attacks.get(action.id) : null;
  return attack?.dashCancel === true && action.phase === 'recover';
}

function start(world: SimWorld, cmd: PlayerCommand): void {
  const player = world.player;
  const { dash } = world.balance;
  const state = world.state.get(abilitiesKey).dash;
  const direction = length(cmd.move) > 0.1 ? normalize(cmd.move) : dirFromFacing(player.facing);
  const metres = player.band === 0 ? player.stats.dashDarkDistance : player.stats.dashDistance;

  player.stamina -= player.stats.dashStaminaCost;
  player.invulnerableMs = player.stats.dashIframeMs;
  player.drawFraction = 0;
  state.velocity = scale(direction, metres / (dash.durationMs / 1000));
  state.action = { ...openAction('dash', 0), phase: 'active', durations: { windup: 0, active: dash.durationMs, recover: 0 } };
  player.action = state.action;

  const from = clone(player.pos);
  world.emit('dash', { actorId: PLAYER_ID, from, to: add(from, scale(direction, metres)) });
  world.makeNoise(from, world.balance.combat.noise.dashM, PLAYER_ID, 'dash');
  if (player.stats.traits.includes('shade-step')) {
    const { ms, radius } = dash.shade;
    world.addLightPool({ pos: from, radius, intensity: 1, ttlMs: ms, source: 'soot' });
  }
}

export function updateDash(world: SimWorld, cmd: PlayerCommand, dtMs: number): void {
  const player = world.player;
  const state = world.state.get(abilitiesKey).dash;
  if (cmd.dash) state.bufferMs = world.balance.combat.inputBufferMs;

  if (state.action && player.action !== state.action) state.action = null;
  if (state.action && player.hitstopMs <= 0) {
    state.action.elapsedMs += dtMs;
    if (state.action.elapsedMs >= state.action.durations.active - EPS) {
      state.action = null;
      player.action = null;
    }
  }
  if (!state.action) {
    player.stamina = Math.min(player.staminaMax, player.stamina + (player.stats.staminaRegenPerSec * dtMs) / 1000);
    if (state.bufferMs > 0 && canDash(world)) {
      start(world, cmd);
      state.bufferMs = 0;
    }
  }
  if (state.action) player.motion.override = state.velocity;
  if (player.hitstopMs <= 0) state.bufferMs = Math.max(0, state.bufferMs - dtMs);
}
