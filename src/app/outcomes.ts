/** What a tick's events change in the run: the door, the checkpoint, the boss's end, the hero's fall. */
import type { AudioEngine } from '../audio';
import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';
import type { createArena } from './arena';
import type { createDeathScene } from './deathScene';
import type { Session } from './session';

export interface OutcomeDeps {
  session: Session;
  arena: ReturnType<typeof createArena>;
  death: ReturnType<typeof createDeathScene>;
  audio: AudioEngine;
  persist(): void;
  /** The hero fell: the death screen takes over. */
  fell(): void;
}

export function book(events: readonly SimEvent[], view: WorldView, deps: OutcomeDeps): void {
  const { session, arena, death } = deps;
  const run = session.daily ? null : session.save.run;
  for (const event of events) {
    switch (event.type) {
      case 'checkpoint:reached':
      case 'shortcut:opened':
        deps.persist();
        break;
      case 'room:exit':
        session.pendingExit = event.to;
        break;
      case 'death':
        if (run && view.actors.some((a) => a.id === event.actorId && a.isBoss)) {
          const tracks = arena.won(event.defId, run.shades[session.levelId]);
          if (tracks) run.shades[session.levelId] = tracks;
        }
        break;
      case 'player:died': {
        const killer = view.actors.find((a) => a.id === event.byId);
        death.begin(session.levelId, { id: killer?.id ?? null, pos: { ...(killer?.pos ?? event.pos) } });
        if (session.daily) session.save.daily!.deaths++;
        else if (run) {
          run.stats.deaths++;
          if (view.actors.some((a) => a.isBoss && a.alive)) {
            run.shades[session.levelId] = arena.fell(run.shades[session.levelId]);
          }
        }
        deps.persist();
        deps.fell();
        deps.audio.die(death.speed);
        break;
      }
    }
  }
}
