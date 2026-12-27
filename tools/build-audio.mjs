/**
 * Builds the sounds in assets/audio/ from the CC0 / CC-BY packs under .downloads/deepseek-research and the
 * v0.1–v3 recordings listed in audio-late.mjs.
 * Trims, normalises and encodes every sound to Ogg Vorbis with an AAC fallback, then ships them as
 * audio-pack.mjs lays them out. Effects all sit at one perceived loudness (their place in the mix is
 * the volume in src/audio/sounds.ts).
 * Run: node tools/build-audio.mjs [name...]   (needs ffmpeg on PATH; names limit what is rebuilt)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { lateLoops, lateSfx } from './audio-late.mjs';
import { CODECS, publish } from './audio-pack.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, '.downloads/deepseek-research');
const SHIPPED = join(ROOT, 'assets/audio');
const TMP = mkdtempSync(join(tmpdir(), 'karafener-audio-'));
/** Where the encoded files stand before they are packed. */
const OUT = join(TMP, 'out');

const impact = (n) => `kenney/impact-sounds/Audio/${n}.ogg`;
const rpg = (n) => `kenney/rpg-audio/Audio/${n}.ogg`;
const cc0 = (n) => `oga/80-CC0-RPG-SFX/${n}.ogg`;
const swish = (n) => `oga/swishes/swishes/swish-${n}.wav`;
const yell = (n) => `oga/yelling_sounds/yelling sounds/${n}.wav`;
const fs = (n) => `freesound/${n}.mp3`;

function ffmpeg(args) {
  const run = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}\n${run.stderr}`);
  return run.stderr;
}

/** Loudest 400 ms of every effect (LUFS), and the highest sample any file may reach (dBFS). */
const SFX_LUFS = -18;
const PEAK_DBFS = -1;
/** How deep the limiter may shave a sharp knock to bring it up to loudness, dB. */
const MAX_LIMIT_DB = 8;

/** Loudest momentary loudness (short sounds padded to the 400 ms window) and sample peak. */
export function measure(file) {
  const run = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'aformat=channel_layouts=mono,apad=pad_dur=0.4,volumedetect,ebur128=metadata=1,ametadata=print:key=lavfi.r128.M:file=-', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const momentary = [...run.stdout.matchAll(/lavfi\.r128\.M=(-?[\d.]+)/g)].map((m) => Number(m[1]));
  return { lufs: Math.max(...momentary), peak: Number(/max_volume: (-?[\d.]+) dB/.exec(run.stderr)[1]) };
}

const limiter = (dbfs) => `alimiter=limit=${(10 ** (dbfs / 20)).toFixed(4)}:attack=2:release=60:level=disabled`;

const TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse';

/** A layer is a source path or { src | lavfi, ss, t, filter, gain, delayMs }; `lavfi` is an ffmpeg signal source. */
function renderSfx(name, layers) {
  const list = layers.map((l) => (typeof l === 'string' ? { src: l } : l));
  const inputs = [];
  const chains = list.map((l, i) => {
    if (l.ss !== undefined) inputs.push('-ss', String(l.ss));
    if (l.t !== undefined) inputs.push('-t', String(l.t));
    if (l.lavfi) inputs.push('-f', 'lavfi', '-i', l.lavfi);
    else inputs.push('-i', join(SRC, l.src));
    const filters = ['aformat=sample_rates=44100:channel_layouts=mono', TRIM];
    if (l.filter) filters.push(l.filter);
    if (l.gain !== undefined) filters.push(`volume=${l.gain}dB`);
    if (l.delayMs) filters.push(`adelay=${l.delayMs}`);
    return `[${i}:a]${filters.join(',')}[a${i}]`;
  });
  const mix =
    list.length === 1
      ? '[a0]anull[m]'
      : `${list.map((_, i) => `[a${i}]`).join('')}amix=inputs=${list.length}:duration=longest:normalize=0[m]`;
  const wav = join(TMP, `${name}.wav`);
  ffmpeg([...inputs, '-filter_complex', `${chains.join(';')};${mix}`, '-map', '[m]', '-c:a', 'pcm_f32le', wav]);
  const raw = measure(wav);
  let gain = Math.min(SFX_LUFS - raw.lufs, PEAK_DBFS - raw.peak + MAX_LIMIT_DB);
  // The codecs overshoot a little: check what was written and pull it back under the ceiling.
  let ceiling = PEAK_DBFS - 0.6;
  for (let attempt = 0; attempt < 4; attempt++) {
    const final = join(TMP, `${name}.final.wav`);
    ffmpeg(['-i', wav, '-af', `volume=${gain.toFixed(2)}dB,${limiter(ceiling)},afade=t=in:d=0.004`, final]);
    encode(name, final, { vorbis: ['-q:a', '2'], aac: ['-b:a', '56k'] });
    const over = Math.max(...['ogg', 'm4a'].map((ext) => measure(join(OUT, `${name}.${ext}`)).peak)) - PEAK_DBFS;
    if (over <= 0) return;
    ceiling -= over + 0.2;
  }
}

/** Seamless loop: the tail of the excerpt is cross-faded into its own head. */
function renderLoop(name, src, { ss, len, fade, lufs, channels, vorbis, aac, linear }) {
  const wav = join(TMP, `${name}.wav`);
  const format = `aformat=sample_rates=44100:channel_layouts=${channels === 1 ? 'mono' : 'stereo'}`;
  // `fade: 0` is a piece composed to loop: cut to its exact length and left alone.
  const cut =
    fade === 0
      ? `[0:a]${format},atrim=0:${len}`
      : `[0:a]${format},asplit[x][y];` +
        `[x]atrim=${fade}:${len + fade},asetpts=PTS-STARTPTS[body];[y]atrim=0:${fade},asetpts=PTS-STARTPTS[head];` +
        `[body][head]acrossfade=d=${fade}:c1=qsin:c2=qsin`;
  // `linear`: one gain for the whole loop, so layers meant to play together keep their balance.
  const level = linear ? '' : `,loudnorm=I=${lufs}:TP=-3:LRA=11,aresample=44100`;
  ffmpeg(['-ss', String(ss), '-t', String(len + fade), '-i', join(SRC, src), '-filter_complex', `${cut}${level}[m]`, '-map', '[m]', '-c:a', 'pcm_f32le', wav]);
  if (!linear) return encode(name, wav, { vorbis, aac });
  const measured = Number(/I:\s+(-?[\d.]+) LUFS/g.exec(ffmpeg(['-i', wav, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']))[1]);
  const final = join(TMP, `${name}.final.wav`);
  ffmpeg(['-i', wav, '-af', `volume=${(lufs - measured).toFixed(2)}dB,${limiter(-3)}`, final]);
  encode(name, final, { vorbis, aac });
}

function encode(name, wav, { vorbis, aac }) {
  const meta = ['-map_metadata', '-1'];
  ffmpeg(['-i', wav, ...meta, '-c:a', 'libvorbis', ...vorbis, join(OUT, `${name}.ogg`)]);
  ffmpeg(['-i', wav, ...meta, '-c:a', 'aac', ...aac, '-movflags', '+faststart', join(OUT, `${name}.m4a`)]);
}

const SFX = {
  ...Object.fromEntries([0, 1, 2, 3].map((i) => [`step-stone-${i + 1}`, [impact(`footstep_concrete_00${i}`)]])),
  ...Object.fromEntries([0, 1, 2, 3].map((i) => [`step-wood-${i + 1}`, [impact(`footstep_wood_00${i}`)]])),
  ...Object.fromEntries([0, 1, 2].map((i) => [`step-soft-${i + 1}`, [impact(`footstep_carpet_00${i}`)]])),
  'swing-1': [swish(2)],
  'swing-2': [swish(4)],
  'swing-3': [swish(7)],
  'hit-1': [impact('impactPunch_medium_000'), { src: rpg('knifeSlice'), gain: -4 }],
  'hit-2': [impact('impactPunch_medium_002'), { src: rpg('knifeSlice2'), gain: -5 }],
  'block-1': [impact('impactMetal_medium_000')],
  'block-2': [impact('impactMetal_medium_002'), { src: cc0('blade_01'), gain: -6 }],
  takedown: [{ src: rpg('knifeSlice2'), gain: 0 }, { src: impact('impactSoft_heavy_000'), delayMs: 90 }],
  'bow-draw': [rpg('creak1')],
  'bow-shoot': [swish(1), { src: impact('impactWood_light_001'), gain: -8 }],
  'arrow-land': [impact('impactWood_medium_002'), { src: cc0('spell_fire_01'), t: 1.1, filter: 'afade=t=out:st=0.6:d=0.5', gain: -6 }],
  absorb: [
    { src: fs('826338_candle_blown_out'), gain: -2 },
    { src: cc0('spell_fire_02'), t: 0.9, filter: 'areverse,afade=t=in:d=0.5', gain: -7 },
  ],
  // A match strike, then the flame catching.
  relight: [
    { src: fs('734665_candle_oil_lamps_lighting'), ss: 0.7, t: 0.9, gain: 8 },
    { src: cc0('spell_fire_04'), t: 1.2, filter: 'lowpass=f=4000,afade=t=in:d=0.2,afade=t=out:st=0.7:d=0.5', gain: -8, delayMs: 350 },
  ],
  dash: [rpg('cloth2'), { src: swish(9), gain: -5 }],
  mend: [{ src: 'oga/fire-1.wav', t: 1.6, filter: 'afade=t=in:d=0.15,afade=t=out:st=1.1:d=0.45' }],
  'alert-1': [yell('1yell1')],
  'alert-2': [yell('1yell4')],
  'alert-3': [yell('2yell3')],
  shout: [{ src: fs('557375_voice_man_hey_far_shout'), ss: 0.95, t: 1.4 }],
  'murmur-1': [yell('3grunt1')],
  'murmur-2': [{ src: fs('788782_vo_grunt_2'), filter: 'lowpass=f=3200' }],
  'hurt-1': [yell('3grunt3')],
  'hurt-2': [yell('3grunt4')],
  die: [{ src: yell('3grunt6'), gain: -2 }, { src: impact('impactSoft_heavy_002'), delayMs: 420 }],
  'player-hurt': [fs('547209_voice_adultmale_paingrunt_09'), { src: impact('impactPunch_heavy_000'), gain: -2 }],
  'crossbow-shoot': [{ src: fs('384919_crossbow_firing_and_hitting'), t: 0.39 }],
  'crossbow-hit': [{ src: fs('384919_crossbow_firing_and_hitting'), ss: 0.71, t: 0.2 }],
  heartbeat: [
    { src: impact('impactSoft_heavy_001'), filter: 'asetrate=44100*0.6,aresample=44100,lowpass=f=140' },
    { src: impact('impactSoft_heavy_001'), filter: 'asetrate=44100*0.55,aresample=44100,lowpass=f=120', gain: -5, delayMs: 260 },
  ],
  // A full lantern's glass, beating dully.
  'lantern-pulse': [
    { src: impact('impactGlass_light_000'), filter: 'asetrate=44100*0.4,aresample=44100,lowpass=f=520,afade=t=out:st=0.18:d=0.2', t: 0.5 },
    { src: impact('impactSoft_heavy_001'), filter: 'asetrate=44100*0.7,aresample=44100,lowpass=f=150', gain: -6 },
  ],
  'ui-move': [rpg('bookFlip2')],
  'ui-confirm': [rpg('bookPlace1')],
  'ui-back': [rpg('bookClose')],
  'ui-open': [rpg('bookOpen')],
  'level-up': [{ src: fs('378799_bell.wav'), t: 2.8, filter: 'afade=t=out:st=1.8:d=1' }],
  'boss-phase': [{ src: fs('454855_tolling_bell'), t: 6.5, filter: 'afade=t=out:st=4.5:d=2' }],
  'boss-sweep': [{ src: swish(11), filter: 'asetrate=44100*0.65,aresample=44100' }, { src: cc0('chain_01'), gain: -8 }],
  'boss-slam': [impact('impactMetal_heavy_000'), impact('impactWood_heavy_001')],
  'boss-fire': [{ src: cc0('spell_fire_03'), t: 2.0, filter: 'afade=t=out:st=1.3:d=0.7' }],
  'boss-throw': [{ src: cc0('chain_02') }, { src: swish(13), filter: 'asetrate=44100*0.75,aresample=44100' }],
  'door': [rpg('doorOpen_1')],
  'echo': [{ src: cc0('spell_01'), t: 1.5, filter: 'afade=t=out:st=0.9:d=0.6' }],
  // The death moment (DESIGN 11): one low hit, a breath, a bell far away.
  'death-low': [
    { src: impact('impactSoft_heavy_001'), filter: 'asetrate=44100*0.45,aresample=44100,lowpass=f=170,apad=pad_dur=0.5' },
    { src: impact('impactMetal_heavy_000'), filter: 'asetrate=44100*0.4,aresample=44100,lowpass=f=300', gain: -12 },
  ],
  // No recorded breath in the packs: shaped noise, one in and one out.
  breath: [
    { lavfi: 'anoisesrc=color=pink:duration=0.55:sample_rate=44100:seed=7', filter: 'highpass=f=500,lowpass=f=1900,afade=t=in:d=0.34,afade=t=out:st=0.36:d=0.19', gain: -6 },
    { lavfi: 'anoisesrc=color=pink:duration=0.95:sample_rate=44100:seed=11', filter: 'highpass=f=220,lowpass=f=1000,afade=t=in:d=0.14,afade=t=out:st=0.2:d=0.75', delayMs: 680 },
  ],
  'death-bell': [
    { src: fs('454855_tolling_bell'), t: 3.2, filter: 'highpass=f=150,lowpass=f=1500,aecho=0.8:0.6:120|290:0.35|0.22,afade=t=out:st=1.6:d=1.6' },
  ],
};

Object.assign(SFX, lateSfx(ROOT, SRC));

const MUSIC = { fade: 3, lufs: -20, channels: 2, vorbis: ['-q:a', '0'], aac: ['-b:a', '56k'] };
const LOOPS = {
  'music-calm': ['oga/deliberate_concealment.ogg', { ...MUSIC, ss: 20, len: 72 }],
  'music-searching': ['oga/I_know_your_secret.ogg', { ...MUSIC, ss: 8, len: 38, fade: 3 }],
  'music-alerted': ['oga/Battle_RPG_Theme.mp3', { ...MUSIC, ss: 12, len: 60 }],
  'music-boss': ['oga/Epic_Boss_Battle_Loop.wav', { ...MUSIC, ss: 0, len: 82, fade: 2, vorbis: ['-b:a', '56k'] }],
  'music-ending': ['oga/moongate_loop.flac', { ...MUSIC, ss: 18, len: 56 }],
  'amb-harbour': [fs('648656_harbor_at_night_ambience'), { ss: 40, len: 36, fade: 4, lufs: -28, channels: 1, vorbis: ['-q:a', '1'], aac: ['-b:a', '48k'] }],
  'amb-fire': ['oga/fire-1.wav', { ss: 0, len: 2.4, fade: 0.4, lufs: -26, channels: 1, vorbis: ['-q:a', '1'], aac: ['-b:a', '48k'] }],
};

Object.assign(LOOPS, lateLoops(ROOT, SRC));

if (!existsSync(SRC)) throw new Error(`Source packs not found: ${SRC}`);
mkdirSync(OUT, { recursive: true });
const only = new Set(process.argv.slice(2));
const wanted = (name) => only.size === 0 || only.has(name);
try {
  for (const [name, layers] of Object.entries(SFX)) if (wanted(name)) renderSfx(name, layers);
  for (const [name, [src, options]] of Object.entries(LOOPS)) if (wanted(name)) renderLoop(name, src, options);
  // A full build is the whole bank: what it no longer has goes.
  publish(OUT, { replace: only.size === 0 });
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
const total = (dir) => readdirSync(join(SHIPPED, dir)).reduce((sum, f) => sum + statSync(join(SHIPPED, dir, f)).size, 0);
console.log(`audio: ${CODECS.map(({ ext, dir }) => `${ext} ${(total(dir) / 1e6).toFixed(2)} MB`).join(', ')}`);
