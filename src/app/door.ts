/** What happens when the hero walks through a room's door. */
import { ZONES } from '../content/cinematics';
import { destination } from './route';
import type { Session } from './session';

export type Arrival =
  /** The next room is built and open. */
  | { kind: 'room'; zone: { art: string; id: string } | null }
  /** Nothing further to play; `last` only behind the last boss's door. */
  | { kind: 'ending'; last: boolean };

/** `open` builds the room behind the door; `persist` saves the run as it stands. */
export function walkThrough(session: Session, to: string, open: (levelId: string) => void, persist: () => void): Arrival {
  persist();
  const run = session.save.run;
  const next = destination(session.levelId, to, run?.beaten ?? [], session.has);
  session.pendingExit = null;
  if (next.kind === 'room') {
    open(next.id);
    persist();
    return { kind: 'room', zone: ZONES[next.id] ?? null };
  }
  // Only the last boss's door ends the story; an unbuilt room just pauses it.
  const last = next.kind === 'ending';
  if (run && next.kind === 'ending') run.profile.completed = true;
  else if (run && next.kind === 'unbuilt') run.levelId = next.id;
  session.write();
  session.running = false;
  return { kind: 'ending', last };
}

/** Whether the door taken has a room behind it. */
export const leadsOn = (session: Session, to: string): boolean =>
  destination(session.levelId, to, session.save.run?.beaten ?? [], session.has).kind === 'room';
