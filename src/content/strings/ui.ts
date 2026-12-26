/**
 * Owner: engineer D. All interface text: Turkish, second person singular, short and dry.
 * No exclamation marks. Casing is written by hand (İ/ı); never use CSS text-transform.
 * Turkish is the source; a translation is another `UiStrings` object registered in `locales`.
 */
const tr = {
  gameTitle: 'Karafener',
  tagline: 'Şehir geceyi yasakladı. Sen geceyi geri çalıyorsun.',

  menu: {
    start: 'Başla',
    continue: 'Devam et',
    newGame: 'Yeni oyun',
    settings: 'Ayarlar',
    credits: 'Emeği geçenler',
    confirmNewGame: 'Defter silinecek. Onayla',
    back: 'Geri',
  },

  pause: {
    title: 'Duraklatıldı',
    resume: 'Devam et',
    restartRoom: 'Odayı baştan al',
    quit: 'Ana ekrana dön',
    cardsOwned: 'Kartların',
    noCards: 'Henüz kartın yok.',
    controls: 'Tuşlar',
  },

  /** [key, action] pairs for the pause ledger. */
  controls: [
    ['WASD', 'Yürü'],
    ['Shift, C', 'Sessiz yürü'],
    ['Sol tık', 'Hançer, infaz'],
    ['Sağ tık, basılı', 'Köz oku'],
    ['Q, basılı', 'Işığı yut'],
    ['Boşluk', 'Gölge adımı'],
    ['R, basılı', 'Yaranı dağla'],
    ['E', 'Kullan'],
    ['X', 'Vazgeç'],
    ['Esc', 'Duraklat'],
  ] as ReadonlyArray<readonly [key: string, action: string]>,

  settings: {
    title: 'Ayarlar',
    master: 'Ana ses',
    music: 'Müzik',
    sfx: 'Efektler',
    screenShake: 'Ekran sarsıntısı',
    reduceFlashes: 'Parlamaları azalt',
    sneakMode: 'Shift ile sessiz yürüyüş',
    sneakHold: 'Basılı tut',
    sneakToggle: 'Aç, kapa',
    on: 'Açık',
    off: 'Kapalı',
    export: 'Oyun kayıtlarını indir',
    exportNote: 'Deneme ve ölüm sayıların yalnız bu tarayıcıda durur. Hiçbir yere gönderilmez.',
  },

  upgrade: {
    title: 'Deftere bir satır yaz',
    level: (n: number) => `Seviye ${n}`,
    hint: '1 ya da 2 tuşu, ya da tıkla.',
  },

  hud: {
    level: (n: number) => `Seviye ${n}`,
    embers: (n: number, cap: number) => `Köz ${n}/${cap}`,
    mend: 'Dağlama',
    band: ['Karanlık', 'Alacakaranlık', 'Aydınlık'] as const,
    exposed: 'Fener seni ele veriyor',
    sneaking: 'Sessiz',
    threat: {
      suspicious: 'Şüphelendiler',
      searching: 'Seni arıyorlar',
      alerted: 'Seni gördüler',
    },
    /** Snuffed-lamp ladder: what the last (or next) snuff costs. */
    ladder: (step: number) => `${step}. ihbar`,
    ladderResponders: (n: number) => (n === 1 ? 'Bir bekçi geliyor' : n === 2 ? 'İki bekçi geliyor' : `${n} bekçi geliyor`),
    ladderPreview: (step: number) => `Yutarsan ${step}. ihbar`,
    xp: (amount: number) => `+${amount} tecrübe`,
    checkpoint: 'Buradan devam edersin',
    secret: 'Gizli not',
    /** Key names as printed on a Turkish keyboard, where they differ from the level data. */
    keyName: { Space: 'Boşluk' } as Record<string, string>,
    /** What a key hint does, for hints that come without their own text. */
    hintByKey: {
      Q: 'Basılı tut, ışığı yut',
      Shift: 'Sessiz yürü',
      Space: 'Gölge adımı',
    } as Record<string, string>,
  },

  death: {
    title: 'Işık seni buldu.',
    skip: 'Bir tuşa bas',
    unknown: 'Kimin vurduğunu göremedin.',
  },
  /** By attack id; missing ids fall back to the killer. */
  deathByAttack: {
    'guard-strike': 'Bekçinin sopası indi.',
    'crossbow-shot': 'Arbalet oku seni buldu.',
    'kandilci-sweep': 'Kandilci sırığını savurdu.',
    'kandilci-slam': 'Kandilci sırığını sapladı.',
    'kandilci-thrust': 'Kandilci sırığını sapladı.',
    'kandilci-whip-lead': 'Kandilcinin ilk kamçısı seni yakaladı.',
    'kandilci-whip': 'Kandilcinin ikinci kamçısı geldi.',
    'kandilci-blind': 'Körlemesine savurdu. Yine de buldu.',
    'kandilci-oil': 'Yağ izi altında tutuştu.',
    'kandilci-lantern': 'Fırlatılan fener seni yaktı.',
    'kandilci-ember': 'Kor çemberinden çıkamadın.',
    'kandilci-scan': 'Tarama ışığı üstünden geçti.',
  } as Record<string, string>,
  deathByKiller: {
    bekci: 'Bir bekçi seni devirdi.',
    arbaletci: 'Arbaletçi seni indirdi.',
    kandilci: 'Kandilci seni yaktı.',
  } as Record<string, string>,

  ending: {
    title: 'Geceyi geri aldın.',
    time: 'Süre',
    deaths: 'Ölüm',
    lamps: 'Yuttuğun lamba',
    takedowns: 'İnfaz',
    alarms: 'Görülme',
    level: 'Seviye',
    cards: 'Kart',
    quit: 'Ana ekrana dön',
  },

  credits: {
    title: 'Emeği geçenler',
    /** [heading, lines] */
    groups: [
      ['Müzik', [
        'deliberate concealment, northivanastan (CC0)',
        'I know your secret, Alexandr Zhelanov (CC-BY 3.0, kısaltıldı)',
        'soundcloud.com/alexandr-zhelanov · creativecommons.org/licenses/by/3.0',
        'Boss Battle Theme, Cleyton Kauffman (CC0)',
        'Epic Boss Battle, Juhani Junkala (CC0)',
        'Moongate, Tsorthan Grove (CC0)',
      ]],
      ['Ses', [
        'Kenney: Impact Sounds, RPG Audio (CC0)',
        'rubberduck: 80 CC0 RPG SFX (CC0)',
        'artisticdude: Swishes (CC0)',
        'HaelDB: Male Grunt/Yelling Sounds (CC0)',
        'AntumDeluge: Fire Crackling (CC0)',
        'Freesound (CC0): Vrymaa, DeqstersLab, Ali_6868, kgeshev, SamuelGremaud,',
        'MrFossy, _MokeyMokey, ValentinPetiteau, Elenalostale',
      ]],
      ['Modeller ve dokular', [
        'Kay Lousberg, KayKit: Adventurers, Character Animations, Dungeon Remastered, Halloween Bits (CC0)',
        'Kenney: Fantasy Town, Castle, Graveyard ve Pirate Kit (CC0)',
        'Quaternius: Fantasy Props ve Medieval Village MegaKit (CC0)',
        'Poly Haven: Cobblestone Floor 04 (CC0)',
      ]],
      ['Yazı', ['Grenze ve Grenze Gotisch, Omnibus-Type (SIL OFL 1.1)']],
      ['Resimler', ['Üretken görsel araçlarla bu oyun için hazırlandı.']],
    ] as ReadonlyArray<readonly [heading: string, lines: readonly string[]]>,
  },
} as const;

/** The shape of `tr` with its literal texts widened, so another language fits it. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { readonly [K in keyof T]: Widen<T[K]> };

export type UiStrings = Widen<typeof tr>;
export type Locale = 'tr' | 'en';

const locales: Partial<Record<Locale, UiStrings>> = { tr };

/** A live binding: importers see the change. Call before the UI is built. */
export let uiStrings: UiStrings = tr;

export function setLocale(locale: Locale): void {
  uiStrings = locales[locale] ?? tr;
}
