/** Names shown on screen. */
import type { Entry } from '../entry';

export default {
  'actor.kandilci': ['Kandilci', 'Boss name: the Lamplighter', 18],
  'actor.canci': ['Çancı', 'Boss name: the Bell-ringer', 18],
  'actor.hayali': ['Hayalî', 'Boss name: the shadow-puppet master', 18],
} as const satisfies Record<string, Entry>;
