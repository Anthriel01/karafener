/** Key hints on the floor, shown until the key has been used once. */
import type { Entry } from '../entry';

export default {
  'hint.Q': ['Işığı yut', 'Floor hint next to the Q key', 24],
  'hint.Shift': ['Sessiz yürü', 'Floor hint next to the Shift key', 24],
  'hint.Space': ['Gölge adımı', 'Floor hint next to the Space key', 24],
  'key.Q': ['Q', 'Key cap', 8],
  'key.Shift': ['Shift', 'Key cap', 8],
  'key.Space': ['Boşluk', 'Key cap: space bar', 10],
} as const satisfies Record<string, Entry>;
