/**
 * What plays where (DESIGN §12): each district has a calm and a tense layer and its own air, the later
 * bosses a listening and a fighting track. Pure; a district's files are fetched only on approach.
 */
import type { MusicState } from './music';
import type { LoopId } from './sounds';

export type Mix = Partial<Record<LoopId, number>>;

export interface Theme {
  music: Partial<Record<MusicState, Mix>>;
  /** The district's air, and how loud. */
  air: readonly [LoopId, number];
}

const layers = (calm: LoopId, searching: Mix, alerted: Mix): Theme['music'] => ({ calm: { [calm]: 1 }, searching, alerted });

/** The customs quarter, where the game starts: as it was. */
const GUMRUK: Theme = {
  music: layers('music-calm', { 'music-searching': 1 }, { 'music-alerted': 1 }),
  air: ['amb-harbour', 1],
};

const TUZ: Theme = {
  music: layers('music-tuz', { 'music-tuz-tense': 0.7 }, { 'music-tuz-tense': 1 }),
  air: ['amb-cave', 1],
};

const DOKUM: Theme = {
  music: layers('music-dokum', { 'music-dokum-tense': 0.6 }, { 'music-dokum-tense': 1 }),
  air: ['amb-foundry', 1],
};

/** The palace pair is one piece: the calm layer stays, the tense one is laid over it. */
const SARAY: Theme = {
  music: layers(
    'music-saray',
    { 'music-saray': 1, 'music-saray-tense': 0.5 },
    { 'music-saray': 1, 'music-saray-tense': 1 },
  ),
  air: ['amb-garden', 1],
};

const bossed = (district: Theme, listening: LoopId, fighting: LoopId): Theme => ({
  air: district.air,
  music: { ...district.music, bossCalm: { [listening]: 1 }, boss: { [fighting]: 1 } },
});

/** No music in the hideout: only water, far down. */
const HIDEOUT: Theme = { music: {}, air: ['amb-cave', 0.25] };

export function themeFor(levelId: string): Theme {
  if (levelId === 'siginak') return HIDEOUT;
  // Kandilci has one track, listening or not.
  if (levelId === 'yaghane') return bossed(GUMRUK, 'music-boss', 'music-boss');
  if (levelId === 'canhane') return bossed(DOKUM, 'music-canci', 'music-canci-fight');
  if (levelId === 'perde-sahnesi') return bossed(SARAY, 'music-hayali', 'music-hayali-fight');
  if (levelId.startsWith('tuz-')) return TUZ;
  if (levelId.startsWith('dokum-')) return DOKUM;
  if (levelId.startsWith('saray-')) return SARAY;
  return GUMRUK;
}

/** Every file the theme of one of these rooms may ask for. Unknown rooms ('end') ask for nothing. */
export function loopsNear(levelId: string, next: readonly string[]): LoopId[] {
  const wanted = new Set<LoopId>();
  for (const id of [levelId, ...next.filter((to) => to !== 'end')]) {
    const theme = themeFor(id);
    wanted.add(theme.air[0]);
    for (const mix of Object.values(theme.music)) for (const loop of Object.keys(mix) as LoopId[]) wanted.add(loop);
  }
  return [...wanted];
}
