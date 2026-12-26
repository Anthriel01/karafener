/**
 * The few words a watchman says over their head, variants `bark.<context>.<n>`: at most four words,
 * serious and tired. No jokes, no explanations. Most state changes are a voice sound only.
 */
import type { Entry } from '../entry';

const LAMP_OUT = 'Watchman, a lamp just went out. Max 4 words.';
const LAMP_AGAIN = 'Watchman, the same lamp went out again. Max 4 words.';
const BODY = 'Watchman finds a fallen colleague. Max 4 words.';
const STEP = 'Watchman hears a footstep. Max 4 words.';
const LOST = 'Watchman lost sight of you. Max 4 words.';
const PARTNER = 'Watchman misses a colleague. Max 4 words.';
const PHASE3 = 'Boss sets himself on fire, last phase. Max 4 words.';
const BOSS_LOST = 'Boss lost you in the dark. Max 4 words.';

export default {
  'bark.lampOut.1': ['Lamba sönmüş.', LAMP_OUT, 28],
  'bark.lampOut.2': ['Işık gitti.', LAMP_OUT, 28],
  'bark.lampOut.3': ['Orası karardı.', LAMP_OUT, 28],

  'bark.lampAgain.1': ['Yine söndü.', LAMP_AGAIN, 28],
  'bark.lampAgain.2': ['Rüzgâr değil bu.', LAMP_AGAIN, 28],

  'bark.body.1': ['Biri yerde yatıyor.', BODY, 28],
  'bark.body.2': ['Nefes almıyor.', BODY, 28],

  'bark.heardStep.1': ['Kim var orada?', STEP, 28],
  'bark.heardStep.2': ['Biri yürüyor.', STEP, 28],
  'bark.heardStep.3': ['Ses geldi.', STEP, 28],

  'bark.lost.1': ['Nereye gitti?', LOST, 28],
  'bark.lost.2': ['Az önce buradaydı.', LOST, 28],

  'bark.partner.1': ['Nerede kaldı?', PARTNER, 28],
  'bark.partner.2': ['Dönmedi.', PARTNER, 28],

  'bark.phaseThree.1': ['Son lamba benim.', PHASE3, 28],
  'bark.phaseThree.2': ['O zaman yanarım.', PHASE3, 28],

  'bark.bossLost.1': ['Neredesin?', BOSS_LOST, 28],
  'bark.bossLost.2': ['Seni bulurum.', BOSS_LOST, 28],
} as const satisfies Record<string, Entry>;
