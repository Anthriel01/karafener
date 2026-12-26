export const SEAL_IDS = ['silent', 'bloodless', 'hidden'] as const;
export type SealId = (typeof SEAL_IDS)[number];

export interface RoomSeals {
  levelId: string;
  /** Seals this room can hand out. */
  offered: SealId[];
  /** Those the current try would earn if the room were left now. */
  holding: SealId[];
  /** Those already on the profile. */
  stored: SealId[];
}
