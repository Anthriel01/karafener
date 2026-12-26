/** Hayalî: "your shadow is in its hands; choose what you teach it" (V1-V3 §5). */
import type { BossDef, MechanicRef } from '../../sim/contracts/content';
import { balance } from '../balance';
import { actorStrings } from '../strings/actors';

const h = balance.late.hayali;
const { perception } = balance;
const [second, third] = h.phaseThresholds;
const [first, quick, mirror] = h.shadowDelayMs;

const attacks = ['hayali-thrust', 'hayali-sweep'];
const opening = { windowMs: h.windowMs, multiplier: h.firstDaggerMultiplier };

// `cut-strings` goes before `shadow-stage`: it reads the backlight as it was when the lamp went.
const cut: MechanicRef = { id: 'cut-strings', cfg: opening };
const tangle: MechanicRef = { id: 'tangle', cfg: { ...opening, reachM: 1.7, arcDeg: 130 } };
const stage: MechanicRef = {
  id: 'shadow-stage',
  cfg: { swapAttackId: 'hayali-swap', veilMs: h.veilMs, nearMs: h.nearMs, standM: h.standM },
};
const swallow: MechanicRef = {
  id: 'curtain-swallow',
  cfg: { attackId: 'hayali-swallow', reachM: h.swallowNearM, cooldownMs: h.swallowCooldownMs },
};
const puppets: MechanicRef = {
  id: 'sew-puppets',
  cfg: {
    attackId: 'hayali-puppets',
    defId: 'golge',
    count: h.puppets,
    everyMs: h.puppetEveryMs,
    asideM: h.puppetAsideM,
    standM: h.standM,
  },
};
const lights = (keepOne: boolean): MechanicRef => ({
  id: 'stage-lights',
  cfg: { everyMs: h.relightEveryMs, keepOne },
});
const stolen = (delayMs: number): MechanicRef => ({
  id: 'stolen-shadow',
  cfg: { delayMs, damage: h.shadowDamage, reachM: h.shadowReachM, arcDeg: h.shadowArcDeg },
});
const tear: MechanicRef = { id: 'tear-cloth' };

const hayali: BossDef = {
  id: 'hayali',
  name: actorStrings.hayali,
  hp: h.hp,
  radius: h.radius,
  speeds: { patrol: 1.4, investigate: 2.6, chase: 3.2 },
  vision: {
    focusDeg: perception.focusDeg,
    focusRange: perception.focusRange,
    peripheralDeg: perception.peripheralDeg,
    peripheralRange: perception.peripheralRange,
  },
  attacks: [...attacks, 'hayali-puppets', 'hayali-swallow', 'hayali-swap'],
  behaviours: [{ id: 'idle' }],
  // Stand-ins until it has a body of its own.
  animset: 'kandilci',
  model: 'kandilci',
  xp: 0,
  unflinching: true,
  noTakedown: true,
  projectileDamageMultiplier: h.arrowDamageMultiplier,
  litDamageMultiplier: h.armorMultiplier,
  armorAlways: true,
  undying: true,
  attackGapMs: h.attackGapMs,
  phases: [
    { atHpFraction: 1, attacks, mechanics: [lights(false), cut, stage, stolen(first), swallow, puppets] },
    { atHpFraction: second, attacks, mechanics: [tear, lights(false), cut, stage, stolen(quick), swallow, puppets] },
    { atHpFraction: third, attacks, mechanics: [tear, lights(true), stage, stolen(mirror), tangle, swallow, puppets] },
    // Not an act: the one point of life that no blade takes.
    {
      atHpFraction: 1 / h.hp,
      attacks: [],
      mechanics: [{ id: 'finale', cfg: { lampsOutEveryMs: h.lampsOutEveryMs, shadowM: h.finaleShadowM } }],
    },
  ],
};

export default hayali;
