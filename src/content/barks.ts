/**
 * Watchman barks as data. A bark is first a voice; only a few also show words
 * (`bark.<context>.<n>` in strings/tr/barks.ts), and then rarely.
 */
export type BarkVoice = 'mutter' | 'ask' | 'tired' | 'boss' | 'none';

export interface BarkDef {
  /** A higher one may replace a lower one, on the same actor or on screen. */
  priority: number;
  voice: BarkVoice;
  words: boolean;
}

const voiced = (priority: number, voice: BarkVoice): BarkDef => ({ priority, voice, words: false });
const spoken = (priority: number, voice: BarkVoice): BarkDef => ({ priority, voice, words: true });

export const BARKS = {
  lampOut: spoken(3, 'ask'),
  lampAgain: spoken(4, 'ask'),
  body: spoken(6, 'ask'),
  heardStep: spoken(3, 'ask'),
  heardBolt: voiced(3, 'ask'),
  glimpse: voiced(2, 'mutter'),
  /** The alarm cry is already in the sound mapping. */
  spotted: voiced(5, 'none'),
  lost: spoken(3, 'tired'),
  uneasy: voiced(1, 'tired'),
  nearMiss: voiced(2, 'mutter'),
  relit: voiced(1, 'tired'),
  partner: spoken(2, 'mutter'),
  aim: voiced(2, 'mutter'),
  phaseTwo: voiced(7, 'boss'),
  phaseThree: spoken(7, 'boss'),
  bossLost: spoken(6, 'boss'),
} as const satisfies Record<string, BarkDef>;

export type BarkContext = keyof typeof BARKS;

export const BARK_RULES = {
  /** The voice comes first; the words follow (a threat is heard before it is read). */
  voiceLeadMs: 150,
  showMs: 2000,
  maxOnScreen: 2,
  /** Between any two lines of words, and between two of the same context. */
  gapMs: 7000,
  sameMs: 20000,
  /** Words of this priority do not wait for the gaps. */
  urgent: 6,
  /** One actor does not grunt twice inside this. */
  actorVoiceMs: 1500,
  idleMs: 12000,
  partnerAfterMs: 14000,
  partnerRangeM: 14,
} as const;
