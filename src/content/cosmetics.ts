/**
 * "Fener Sayfaları" (DESIGN §10): twelve looks. Most are earned by a deed, the rest come out of the
 * lantern chest. No look may use saffron (that word means danger) or change what can be seen.
 */
export type CosmeticSlot = 'cloak' | 'glass' | 'dagger' | 'trail';
export const COSMETIC_SLOTS: readonly CosmeticSlot[] = ['cloak', 'glass', 'dagger', 'trail'];

/** What has to happen for a look to be earned; `chest` looks only come out of a chest. */
export type Deed =
  | { kind: 'chest' }
  | { kind: 'boss'; boss: string }
  /** All three seals in one room. */
  | { kind: 'fullSeals' }
  /** A room with watchmen finished without ever standing in lit light. */
  | { kind: 'unlit' }
  /** A room finished under a shift condition. */
  | { kind: 'shift' }
  /** `count` secrets found. */
  | { kind: 'names'; count: number };

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  /** Colour as the renderer and the HUD read it. */
  color: number;
  deed: Deed;
}

export const COSMETICS: readonly Cosmetic[] = [
  { id: 'cloak-murekkep', slot: 'cloak', color: 0x22304a, deed: { kind: 'chest' } },
  { id: 'cloak-yosun', slot: 'cloak', color: 0x3c4a2a, deed: { kind: 'boss', boss: 'kandilci' } },
  { id: 'cloak-kokboya', slot: 'cloak', color: 0x5a2a2e, deed: { kind: 'boss', boss: 'canci' } },
  { id: 'cloak-kirec', slot: 'cloak', color: 0x8d887a, deed: { kind: 'boss', boss: 'hayali' } },
  { id: 'glass-bakir-yesili', slot: 'glass', color: 0x6fae95, deed: { kind: 'chest' } },
  { id: 'glass-sutlu', slot: 'glass', color: 0xe6e2d6, deed: { kind: 'fullSeals' } },
  { id: 'glass-civit', slot: 'glass', color: 0x6b86c9, deed: { kind: 'names', count: 3 } },
  { id: 'dagger-kemik', slot: 'dagger', color: 0xd9cdb4, deed: { kind: 'chest' } },
  { id: 'dagger-kara', slot: 'dagger', color: 0x1c2224, deed: { kind: 'shift' } },
  { id: 'trail-is', slot: 'trail', color: 0x010203, deed: { kind: 'unlit' } },
  { id: 'trail-kul', slot: 'trail', color: 0x6d6a64, deed: { kind: 'chest' } },
  { id: 'trail-deniz', slot: 'trail', color: 0x12353f, deed: { kind: 'chest' } },
];

/** What is worn; a missing slot means the look the hero starts with. */
export type LookSet = Partial<Record<CosmeticSlot, string>>;

export const cosmeticById = (id: string): Cosmetic | undefined => COSMETICS.find((c) => c.id === id);

/** The worn colours, for whoever draws them. */
export const lookColors = (equipped: LookSet): Partial<Record<CosmeticSlot, number>> =>
  Object.fromEntries(
    COSMETIC_SLOTS.flatMap((slot) => {
      const look = cosmeticById(equipped[slot] ?? '');
      return look && look.slot === slot ? [[slot, look.color]] : [];
    }),
  );
