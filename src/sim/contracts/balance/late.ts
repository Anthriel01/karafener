/** v2 and v3 numbers: sound, Zemheri, Çancı, Hayalî. Values live in `content/balance/late.ts`. */

export interface SoundBalance {
  /** A noise this close to one end of a conduit comes out of the other, m. */
  conduitM: number;
  /** Radius of the noise a rung bell makes, m. */
  bellRadius: number;
  /** An arrow or a blade this close to a bell rings it, m. */
  bellHitM: number;
  /** The hammer lifts this long before it strikes, ms. */
  hammerRaiseMs: number;
  /** "Keten Taban": running steps carry this fraction as far. */
  quietSolesScale: number;
  /** "Yankı": sound that went through a conduit carries this much further. */
  echoConduitScale: number;
}

export interface ZemheriBalance {
  /** The ground around the player that has to stay dark, m. */
  aroundM: number;
  /** Dark this long: the breath fogs and the sounds draw back. */
  chillMs: number;
  /** Dark this long: it comes in from the edge. */
  enterMs: number;
  /** The same with "Kış Nefesi". */
  winterBreathMs: number;
  /** It comes in at least this far from the player, m. */
  enterFarM: number;
  speed: number; // m/s
  radius: number; // m
  /** Movement closer than this is heard, m. */
  hearM: number;
  /** A still player is not touched: movement heard this recently still counts, ms. */
  heardMs: number;
  damage: number;
  hitstopMs: number;
  /** After a touch it cannot touch again for this long, ms. */
  touchCooldownMs: number;
  /** Any light this close drives it off, m. */
  banishM: number;
}

export interface CanciBalance {
  hp: number;
  radius: number;
  lightDamage: number;
  heavyDamage: number;
  /** Damage taken outside a stagger window, in any light. */
  armorMultiplier: number;
  arrowDamageMultiplier: number;
  attackGapMs: number;
  /** How far it hears the player's sounds, by kind, m; kinds not listed keep their own radius. */
  ears: { footstep: number; dash: number; arrow: number; combat: number; lamp: number };
  /** A creeping player is found only this close, m. */
  sneakHearM: number;
  /** Nothing heard for this long: it has lost the player. */
  forgetMs: number;
  /** While it has lost the player it stops to listen this often, ms. */
  listenEveryMs: number;
  /** Stagger window after it strikes a bell, ms; the first dagger in it hits harder. */
  windowMs: number;
  firstDaggerMultiplier: number;
  /** A bell it has struck stays cracked this long, ms. */
  bellCrackMs: number;
  /** How fast it rushes a ringing bell, m/s, and how close it swings from. */
  bellRushSpeed: number;
  bellReachM: number;
  /** A ringing it cannot reach is given up after this long, ms. */
  lureMs: number;
  waveSpeed: number; // m/s
  waveRadiusM: number;
  /** Between the two rings from 66 %, ms. */
  waveGapMs: number;
  /** Time to stop before a move counts while it listens, ms. */
  listenGraceMs: number;
  listenReachM: number;
  chargeM: number;
  /** Hammer period multiplier from 66 %. */
  hammerPeriodScale: number;
  /** From 30 % it rings its own bells this often and is deaf afterwards. */
  tollEveryMs: number;
  deafMs: number;
  phaseThresholds: readonly [number, number];
}

export interface HayaliBalance {
  hp: number;
  radius: number;
  lightDamage: number;
  heavyDamage: number;
  armorMultiplier: number;
  arrowDamageMultiplier: number;
  attackGapMs: number;
  /** Delay of the stolen shadow by phase, ms. */
  shadowDelayMs: readonly [number, number, number];
  shadowDamage: number;
  /** Reach and arc of the shadow's blade. */
  shadowReachM: number;
  shadowArcDeg: number;
  /** Strings cut: stagger window, ms. */
  windowMs: number;
  firstDaggerMultiplier: number;
  /** It performs from behind the cloth this long, then steps through to strike for that long, ms. */
  veilMs: number;
  nearMs: number;
  /** How far from the curtain it stands while it performs, and from the player when it steps in, m. */
  standM: number;
  /** Its stage hands relight a lamp this often, ms. */
  relightEveryMs: number;
  /** Lights itself only up to this far behind it, m. */
  swallowNearM: number;
  swallowCooldownMs: number;
  /** Puppets it may keep on stage, how often it sews them and where (metres aside). */
  puppets: number;
  puppetEveryMs: number;
  puppetAsideM: number;
  phaseThresholds: readonly [number, number];
  /** Metres from the last lamp where the stolen shadow stands at the end. */
  finaleShadowM: number;
  /** Between two city lamps going out at the end, ms. */
  lampsOutEveryMs: number;
}

export interface LateBalance {
  sound: SoundBalance;
  zemheri: ZemheriBalance;
  canci: CanciBalance;
  hayali: HayaliBalance;
}
