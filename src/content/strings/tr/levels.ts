/** Room names. */
import type { Entry } from '../entry';

export default {
  'level.test-yard.name': ['Deneme Avlusu', 'Test room name (development only)', 24],
  'level.gumruk-sokak.name': ['Gümrük Sokağı', 'Room name', 24],
  'level.gumruk-avlu.name': ['Gümrük Avlusu', 'Room name', 24],
  'level.gumruk-esik.name': ['Yağhane Eşiği', 'Room name', 24],
  'level.yaghane.name': ['Yağhane', 'Room name: the boss room', 24],
} as const satisfies Record<string, Entry>;
