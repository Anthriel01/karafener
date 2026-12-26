/** Turkish room names for `content/levels`; screens translate by level id. */
import levels from './tr/levels';

export const levelStrings = {
  testYard: { name: levels['level.test-yard.name'][0] },
  sokak: { name: levels['level.gumruk-sokak.name'][0] },
  avlu: { name: levels['level.gumruk-avlu.name'][0] },
  esik: { name: levels['level.gumruk-esik.name'][0] },
  yaghane: { name: levels['level.yaghane.name'][0] },
} as const;
