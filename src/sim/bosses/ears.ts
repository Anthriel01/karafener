/** What reaches a boss that has `ears`. The sound system has already applied hammers and conduits. */
import { clone, distance } from '../../core/math';
import type { BossDef } from '../contracts/content';
import type { SimEventOf } from '../contracts/events';
import type { ActorState } from '../contracts/state';
import '../contracts/sound';
import type { SimWorld } from '../contracts/world';
import { brainKey, earsKey } from './state';

export function hearSound(world: SimWorld, boss: ActorState, sound: SimEventOf<'sound'>): void {
  const { ears } = boss.def as BossDef;
  const state = boss.state.get(earsKey);
  if (!ears || state.deafMs > 0 || sound.sourceId === boss.id) return;
  const away = distance(boss.pos, sound.pos);
  // The clang of a blade on its own body says nothing about where the thief stands now.
  if (sound.kind === 'combat' && away <= boss.radius + 0.5) return;
  const muffle = world.lineOfSight(sound.pos, boss.pos) ? 1 : world.balance.perception.wallMuffle;
  if (away > (ears.reach[sound.kind] ?? sound.radius) * muffle) return;
  state.heard = { ...clone(sound.pos), atMs: boss.state.get(brainKey).clockMs };
}

export function hearBell(boss: ActorState, bell: SimEventOf<'bell:rung'>): void {
  if (!(boss.def as BossDef).ears || bell.byId === boss.id) return;
  boss.state.get(earsKey).rung = { bellId: bell.bellId, x: bell.pos.x, z: bell.pos.z };
}
