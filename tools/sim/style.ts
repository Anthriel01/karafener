/** What a bot is willing to do. The skill bot does everything; each exploit bot does one thing. */
export interface Style {
  id: string;
  melee: boolean;
  arrows: boolean;
  /** `smart`: darken the boss and keep some embers; `all`: every light it can reach; `none`. */
  lamps: 'smart' | 'all' | 'none';
  mend: 'smart' | 'always' | 'never';
  stance: 'free' | 'corner' | 'circle' | 'dashing' | 'hiding';
  /** Reads telegraphs; the dash spammer trusts its invulnerable frames instead. */
  defends: boolean;
}

export const BALANCED: Style = {
  id: 'balanced',
  melee: true,
  arrows: true,
  lamps: 'smart',
  mend: 'smart',
  stance: 'free',
  defends: true,
};

const style = (id: string, patch: Partial<Style>): Style => ({ ...BALANCED, ...patch, id });

/** Degenerate play that must not beat the boss. */
export const EXPLOITS: Style[] = [
  style('arrows-only', { melee: false }),
  style('dagger-only', { arrows: false, lamps: 'none', mend: 'never' }),
  style('dash-forever', { arrows: false, lamps: 'none', mend: 'never', stance: 'dashing', defends: false }),
  // Keeps the iron on the wound whatever the boss is doing.
  style('always-mending', { mend: 'always' }),
  style('corner-camper', { stance: 'corner' }),
  style('cauldron-circler', { stance: 'circle' }),
  // Fills the lantern and never spends it: the full-lantern rule has to punish this.
  style('lamp-hoarder', { arrows: false, lamps: 'all', mend: 'never' }),
];

/** Not exploits: ordinary ways to play, shown next to them for scale. */
export const REFERENCES: Style[] = [
  style('balanced', {}),
  style('dark-only', { arrows: false, stance: 'hiding' }),
];
