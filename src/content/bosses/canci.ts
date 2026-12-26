/** Çancı: "it sees nothing; choose what it hears" (V1-V3 §4). */
import type { BossDef, MechanicRef } from '../../sim/contracts/content';
import { balance } from '../balance';
import { actorStrings } from '../strings/actors';

const c = balance.late.canci;
const [second, third] = c.phaseThresholds;

const attacks = ['canci-sweep', 'canci-slam', 'canci-wave', 'canci-listen', 'canci-charge'];

// The ears lead: everything after them acts on what they made of the tick.
const ears: MechanicRef = { id: 'echo-ears', cfg: { forgetMs: c.forgetMs } };
const bait: MechanicRef = {
  id: 'bell-bait',
  cfg: {
    attackId: 'canci-strike',
    windowMs: c.windowMs,
    multiplier: c.firstDaggerMultiplier,
    crackMs: c.bellCrackMs,
    rushSpeed: c.bellRushSpeed,
    reachM: c.bellReachM,
    lureMs: c.lureMs,
  },
};
const listen: MechanicRef = {
  id: 'stillness',
  cfg: { attackId: 'canci-listen', graceMs: c.listenGraceMs, reachM: c.listenReachM, everyMs: c.listenEveryMs },
};
const charge: MechanicRef = { id: 'charge', cfg: { attackId: 'canci-charge', metres: c.chargeM } };
const wave = (rings: number): MechanicRef => ({
  id: 'shockwave',
  cfg: { attackId: 'canci-wave', rings, gapMs: c.waveGapMs, speed: c.waveSpeed, radius: c.waveRadiusM },
});
const quicken: MechanicRef = { id: 'hammer-quicken', cfg: { periodScale: c.hammerPeriodScale } };
const toll: MechanicRef = {
  id: 'self-toll',
  cfg: { attackId: 'canci-toll', everyMs: c.tollEveryMs, deafMs: c.deafMs, forgetMs: c.forgetMs },
};

const canci: BossDef = {
  id: 'canci',
  name: actorStrings.canci,
  hp: c.hp,
  radius: c.radius,
  speeds: { patrol: 1.4, investigate: 2.2, chase: 3.0 },
  // Blind: sight reaches nothing but what it bumps into.
  vision: { focusDeg: 0, focusRange: 0, peripheralDeg: 0, peripheralRange: 0 },
  ears: { sneakM: c.sneakHearM, reach: c.ears },
  attacks: [...attacks, 'canci-strike', 'canci-toll'],
  behaviours: [{ id: 'idle' }],
  // Stand-ins until it has a body of its own.
  animset: 'kandilci',
  model: 'kandilci',
  xp: 0,
  unflinching: true,
  noTakedown: true,
  projectileDamageMultiplier: c.arrowDamageMultiplier,
  litDamageMultiplier: c.armorMultiplier,
  armorAlways: true,
  attackGapMs: c.attackGapMs,
  phases: [
    { atHpFraction: 1, attacks, mechanics: [ears, bait, listen, charge, wave(1)] },
    { atHpFraction: second, attacks, mechanics: [ears, bait, listen, charge, wave(2), quicken] },
    {
      atHpFraction: third,
      attacks,
      mechanics: [ears, bait, toll, listen, charge, wave(2), { id: 'hammer-break' }],
    },
  ],
};

export default canci;
