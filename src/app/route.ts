/**
 * The order of the rooms (V1-V3 §1) and where a door really leads. A level's own exit is followed,
 * except out of the hideout, which depends on how far the run is. Rooms that are not built yet are
 * walked past, so an unfinished district never breaks the game.
 */
export const ROUTE: readonly string[] = [
  'gumruk-sokak', 'gumruk-avlu', 'gumruk-esik', 'yaghane', 'siginak',
  'tuz-rampa', 'tuz-setler', 'tuz-ambar', 'gumruk-vardiya',
  'dokum-avlu', 'dokum-oluk', 'dokum-potahane', 'canhane', 'siginak',
  'saray-bahce', 'saray-atolye', 'perde-sahnesi',
];

export const HIDEOUT = 'siginak';
/** Only this room's door ends the story. */
export const LAST_ROOM = 'perde-sahnesi';

export type Destination =
  | { kind: 'room'; id: string }
  /** The true ending, after the last boss. */
  | { kind: 'ending' }
  /** Nothing further is built: the story pauses here. `id` is where it will go on. */
  | { kind: 'unbuilt'; id: string };

/** The room after `from` in the story; the hideout leads on to whichever district is next. */
function after(from: string, beaten: readonly string[]): string | null {
  if (from === HIDEOUT) return beaten.includes('canci') ? 'saray-bahce' : 'tuz-rampa';
  const at = ROUTE.indexOf(from);
  return at >= 0 ? (ROUTE[at + 1] ?? null) : null;
}

export function destination(
  from: string,
  exitTo: string,
  beaten: readonly string[],
  has: (id: string) => boolean,
): Destination {
  // A door may still say "end" while the rooms behind it are being written.
  if (from === LAST_ROOM) return { kind: 'ending' };
  const wanted = from === HIDEOUT || exitTo === 'end' ? after(from, beaten) : exitTo;
  if (wanted === null) return { kind: 'ending' };
  const next = builtFrom(wanted, beaten, has);
  return next === null ? { kind: 'unbuilt', id: wanted } : { kind: 'room', id: next };
}

/** `wanted`, or the first built room after it. */
export function builtFrom(wanted: string, beaten: readonly string[], has: (id: string) => boolean): string | null {
  const seen = new Set<string>();
  for (let id: string | null = wanted; id !== null && !seen.has(id); id = after(id, beaten)) {
    if (has(id)) return id;
    seen.add(id);
  }
  return null;
}

/**
 * The room a saved run should open in. A save can name a room that does not exist (yet, or any
 * more): then the first built room after it, else the last built one before it.
 */
export function roomToOpen(
  saved: string | undefined,
  beaten: readonly string[],
  has: (id: string) => boolean,
  start: string,
): string {
  if (!saved) return start;
  if (has(saved)) return saved;
  const at = ROUTE.indexOf(saved);
  if (at < 0) return start;
  return builtFrom(saved, beaten, has) ?? [...ROUTE.slice(0, at)].reverse().find(has) ?? start;
}

/** The rooms in story order, each once (the ledger of seals); the hideout hands out none. */
export const rooms = (has: (id: string) => boolean): string[] =>
  [...new Set(ROUTE)].filter((id) => id !== HIDEOUT && has(id));
