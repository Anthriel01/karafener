/**
 * v0.1–v3 effects, cut from the CC0 freesound recordings in references/sesler/v1-v3/ (named by their
 * freesound id). Read by build-audio.mjs; licences and authors are in assets/audio/CREDITS.md.
 */
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const PIPE = 'highpass=f=300,lowpass=f=2400,aecho=0.8:0.7:11|23:0.45|0.3';

export function lateSfx(root, src) {
  const dir = join(root, 'references/sesler/v1-v3');
  const found = new Map();
  for (const folder of readdirSync(dir)) {
    for (const file of readdirSync(join(dir, folder))) found.set(file.split('_')[0], join(dir, folder, file));
  }
  /** One cut: from `ss`, `t` seconds long, faded out over the last `out` seconds. */
  const cut = (id, ss, t, { out = 0.08, filter, gain, delayMs } = {}) => {
    if (!found.has(id)) throw new Error(`No recording ${id} under ${dir}`);
    const fade = `afade=t=out:st=${Math.max(0, t - out).toFixed(2)}:d=${out}`;
    // Trimming happens first in the chain, so the fade is timed from the sound itself.
    return { src: relative(src, found.get(id)), ss, t, gain, delayMs, filter: filter ? `${filter},${fade}` : fade };
  };
  const low = (rate) => `asetrate=44100*${rate},aresample=44100`;

  return {
    // The watchman's staff: four taps of an iron-shod stick on stone.
    ...Object.fromEntries(
      [
        [0.08, 0.02],
        [1.76, 0.47],
        [3.49, 0.86],
        [5.2, 1.18],
      ].map(([tap, tip], i) => [
        `staff-${i + 1}`,
        [
          cut('435775', tap, 0.45, { out: 0.2, filter: 'highpass=f=90' }),
          cut('104373', tip, 0.2, { gain: -16, filter: 'highpass=f=1500' }),
        ],
      ]),
    ),
    // The rope parts, then the lamp meets the ground.
    'lamp-cut': [
      cut('443833', 0, 0.2),
      cut('349847', 8.1, 0.35, { gain: -6 }),
      cut('758207', 0, 0.9, { out: 0.4, delayMs: 380, gain: -2 }),
    ],
    'screen-torn': [cut('844089', 1.74, 0.55, { out: 0.2 })],
    'deflect-1': [cut('538024', 5.87, 0.22), cut('30932', 0, 0.4, { out: 0.2, gain: -3 })],
    'deflect-2': [cut('538024', 2.22, 0.2), cut('30932', 1.6, 0.35, { out: 0.15, gain: -3 })],
    ...Object.fromEntries(
      [
        [27.96, 0.36, 2.1],
        [28.33, 0.38, 3.6],
        [28.72, 0.42, 11.4],
      ].map(([step, length, straps], i) => [
        `armour-step-${i + 1}`,
        [cut('770083', step, length, { out: 0.15 }), cut('805470', straps, 0.3, { gain: -14 })],
      ]),
    ),
    'armour-ready': [cut('805470', 6.55, 0.55, { out: 0.15 })],
    curfew: [cut('805156', 0, 7, { out: 3 })],
    'curfew-final': [cut('553299', 4.95, 9, { out: 4 })],
    'hammer-raise': [cut('609759', 35.9, 0.7, { out: 0.25, filter: 'afade=t=in:d=0.3,lowpass=f=1800' })],
    hammer: [
      cut('844095', 1.84, 0.6, { out: 0.3, filter: low(0.72) }),
      cut('609759', 36.7, 0.8, { out: 0.5, filter: 'lowpass=f=900', gain: -3 }),
      cut('395878', 4.39, 0.4, { out: 0.2, gain: -8 }),
    ],
    'hammer-broken': [cut('475416', 0.72, 0.9, { out: 0.5, filter: low(0.8) })],
    // Heard through a copper conduit: a narrow band and a short metallic ring (docs/research).
    'pipe-1': [
      cut('415149', 13.66, 0.6, { out: 0.25, filter: PIPE }),
      cut('695566', 0.44, 0.7, { gain: -18, out: 0.4, filter: PIPE }),
    ],
    'pipe-2': [
      cut('415149', 19.91, 0.6, { out: 0.25, filter: PIPE }),
      cut('695566', 11.5, 0.7, { gain: -18, out: 0.4, filter: PIPE }),
    ],
    handbell: [cut('532649', 0, 1.8, { out: 0.7 })],
    // Three hanging bells, told apart by pitch: about 127, 467 and 1811 Hz.
    'bell-low': [cut('397352', 0.3, 4.5, { out: 2 })],
    'bell-mid': [cut('857937', 0, 3.5, { out: 1.6 })],
    'bell-high': [cut('674043', 0.27, 3, { out: 1.4 })],
    'bell-dull': [cut('857937', 0, 0.45, { out: 0.3, filter: 'lowpass=f=600' })],
    'bell-crack': [cut('724854', 13.84, 1.6, { out: 0.8 })],
    // The mallet on its own bronze.
    toll: [cut('853153', 0.04, 5, { out: 2.5 })],
    // Zemheri: the breath fogging, the karakoncolos coming in over the stones, and leaving.
    'frost-breath': [cut('519438', 0.42, 0.95, { out: 0.3 })],
    karakoncolos: [cut('353663', 0.65, 1.4, { out: 0.35 }), cut('738784', 8.2, 1, { gain: -6, out: 0.3 })],
    'karakoncolos-gone': [
      cut('514794', 0.6, 1.1, { out: 0.6 }),
      cut('738784', 11.2, 0.9, { gain: -16, out: 0.5, delayMs: 200 }),
    ],
    billow: [cut('57280', 9.15, 0.9, { out: 0.3 })],
    // Puppet wood knocking twice.
    puppet: [
      cut('543705', 16.75, 0.35, { filter: 'highpass=f=150' }),
      cut('543705', 17.35, 0.4, { filter: 'highpass=f=150', delayMs: 160 }),
    ],
  };
}

/** District music (calm and tense layers), the two later bosses and the district ambiences. */
export function lateLoops(root, src) {
  const at = (file) => relative(src, join(root, 'references/sesler/v1-v3', file));
  const music = { channels: 2, lufs: -21, linear: true, vorbis: ['-b:a', '56k'], aac: ['-b:a', '48k'] };
  const air = { channels: 1, linear: true, fade: 4, vorbis: ['-b:a', '40k'], aac: ['-b:a', '40k'] };
  const loop = (file, len, { ss = 0, fade = 0, ...rest } = {}) => [at(file), { ...music, ss, len, fade, ...rest }];
  const tuz = '18-muzik-tuzhane';
  const dokum = '19-muzik-dokumhane';
  const saray = '20-muzik-saray';
  const canci = '21-muzik-boss-canci';
  const hayali = '22-muzik-boss-hayali';
  return {
    'music-tuz': loop(`${tuz}/lonely_echoes_loop_0.flac`, 76.8),
    'music-tuz-tense': loop(`${tuz}/eyes_in_the_shadows_loop.flac`, 64),
    'music-dokum': loop(`${dokum}/Factory.ogg`, 48, { ss: 4, fade: 3 }),
    'music-dokum-tense': loop(`${dokum}/Searching.ogg`, 56, { ss: 2, fade: 3 }),
    // Two layers of one piece, cut at the same bar (85 BPM, 20 bars) so they stay in step.
    'music-saray': loop(`${saray}/a_newcomer_main_layer.wav`, 56.4706, { fade: 2.8235 }),
    'music-saray-tense': loop(`${saray}/a_newcomer_extra_layer.wav`, 56.4706, { fade: 2.8235 }),
    'music-canci': loop(`${canci}/Negev_Desert_Loop.wav`, 42),
    'music-canci-fight': loop(`${canci}/Negev_Fight_Loop.wav`, 36.923),
    'music-hayali': loop(`${hayali}/musicbox1_spooky_waltz.ogg`, 48, { fade: 3 }),
    'music-hayali-fight': loop(`${hayali}/death_waltz.ogg`, 56, { fade: 3 }),
    'amb-cave': [at(`${tuz}/867586_amb_cavern_drips_rumbles.mp3`), { ...air, ss: 15, len: 32, lufs: -30 }],
    'amb-foundry': [at(`${dokum}/173991_amb_foundry_furnace.mp3`), { ...air, ss: 5, len: 24, lufs: -30 }],
    'amb-garden': [at(`${saray}/721089_amb_garden_night.mp3`), { ...air, ss: 30, len: 36, lufs: -32 }],
  };
}
