// What if the novice differed only as opus.md says (1.3x hit, 350 ms), without my extra handicaps?
import { PROFILES } from './mind';
import { career } from './career';
import { patched } from './overrides';
import { summarise } from './stats';
Object.assign(PROFILES.novice, { aimError: PROFILES.average.aimError, noise: PROFILES.average.noise, greed: PROFILES.average.greed, mendBelow: PROFILES.average.mendBelow, aimMs: PROFILES.average.aimMs });
for (const shadowMend of [1, 2]) {
  const c = patched({ hp: 2000, p2: 0.76, p3: 0.45, ember1: 0, shadowMend });
  const s = summarise(Array.from({ length: 150 }, (_, i) => career({ profile: 'novice', seed: 1000 + i }, c)));
  console.log('pure-1.3x novice shadowMend', shadowMend, { first: s.firstTry, median: s.median, above12: s.above12, len: s.length[0] });
}
