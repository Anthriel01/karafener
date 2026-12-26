/** Owner: engineer D. The dice of one room: the same run, room and try always roll the same. */
export function roomSeed(runSeed: number, levelId: string, attempt: number): number {
  let h = (0x811c9dc5 ^ runSeed) >>> 0;
  for (const ch of `${levelId}|${attempt}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h || 1;
}
