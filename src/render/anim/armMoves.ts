/**
 * Choreography the pack has no clips for: what the arms do with long, odd or heavy things. Model
 * units, written for the right hand (the body's right is -x); `left` says how the other one follows.
 */

export interface Key {
  /** Where the hand is. */
  grip: readonly [number, number, number];
  /** Where the held thing's far end points: heading (negative is the right side) and elevation, radians. */
  yaw: number;
  pitch: number;
  /** Torso turn (negative draws the right shoulder back), forward bend, head turn. */
  twist: number;
  bend: number;
  head: number;
}

export interface ArmMove {
  wound: Key;
  hit: Key;
  follow: Key;
  /** Two hands on one shaft: the left one this far along it from the right. */
  second?: number;
  /** `mirror`: the left arm does the same on its side. `only`: the left arm alone does it. */
  left?: 'mirror' | 'only';
  /** A bell being rung: strength of the wrist's shake. */
  shake?: number;
  /** Hearing someone out: the free hand cups the ear, the head tips this far and hunts about. */
  cup?: number;
  /** What the other arm holds meanwhile, when this one works alone. */
  off?: Hold;
  /** The working (left) arm drawn out this much longer, so it clears a big hood. */
  stretch?: number;
}

/** An arm held out while standing and walking. */
export interface Hold {
  grip: readonly [number, number, number];
  /** Where the held thing points; absent leaves the wrist as the hand falls. */
  dir?: readonly [number, number, number];
}

export interface Carry {
  right?: Hold;
  left?: Hold;
  /** Fore and aft travel of the hands with the stride, model units. */
  swing: number;
}

const key = (grip: Key['grip'], yaw: number, pitch: number, twist = 0, bend = 0, head = 0): Key => ({ grip, yaw, pitch, twist, bend, head });
const still = (at: Key, extra: Partial<ArmMove> = {}): ArmMove => ({ wound: at, hit: at, follow: at, ...extra });

/** Drawn back on the right, level: comes round to the front and past it. */
const sweep = (second: number, high = 0): ArmMove => ({
  wound: key([-0.56, 0.98 + high, -0.18], -2.2 - high, 0.18 + high, -0.75),
  hit: key([-0.2, 0.86, 0.46], 0, -0.06, 0, 0.14),
  follow: key([0.14, 0.86, 0.34], 1.8 + high, -0.06, 0.6, 0.1),
  second,
});

export type MoveSet = Readonly<Record<string, ArmMove>>;

/** The pole stood upright at his side while the free hand throws. */
const PARKED: Hold = { grip: [-0.56, 0.88, 0.16], dir: [-0.14, 0.98, 0.1] };

const kandilci: MoveSet = {
  // The lantern goes over the shoulder, the arm wide of the hood: the whole body arches back.
  'kandilci-lantern': {
    wound: key([-0.86, 2.2, -0.12], -0.8, 1.5, 0.7, -0.3, -0.15),
    hit: key([-0.66, 2.0, 0.5], 0, 0.6, -0.1, 0.06),
    follow: key([-0.34, 0.8, 0.6], 0, -0.3, -0.5, 0.3),
    left: 'only',
    off: PARKED,
    stretch: 1.8,
  },
  // The oil is slung from the knee: the hand far out and low behind, then skimmed round in front.
  'kandilci-oil': {
    wound: key([-0.96, 0.6, -0.28], -1.2, -0.3, 0.85, 0.34, -0.3),
    hit: key([-0.6, 0.55, 0.62], -0.3, -0.1, -0.15, 0.36),
    follow: key([0.0, 0.92, 0.66], 0.8, 0.3, -0.75, 0.22),
    left: 'only',
    off: PARKED,
    stretch: 1.35,
  },
  'kandilci-sweep': sweep(-0.34),
  // Wrapped across the body to the other side: a backhand, so it can be told from the sweep.
  'kandilci-whip-lead': {
    wound: key([0.1, 1.08, 0.26], 2.15, 0.3, 0.7),
    hit: key([-0.22, 0.9, 0.48], 0, -0.02, 0, 0.1),
    follow: key([-0.56, 0.9, 0.08], -1.8, -0.02, -0.55, 0.08),
    second: -0.3,
  },
  // The late second lash comes from overhead.
  'kandilci-whip': {
    wound: key([-0.3, 1.56, -0.12], 0, 2.15, -0.1, -0.28),
    hit: key([-0.22, 1.02, 0.52], 0, -0.08, 0, 0.3),
    follow: key([-0.22, 0.78, 0.5], 0, -0.42, 0, 0.42),
    second: 0.32,
  },
  // Pulled to the hip, level, pointing: then the whole reach of it.
  'kandilci-thrust': {
    wound: key([-0.46, 0.9, -0.34], 0, 0.04, -0.55),
    hit: key([-0.22, 0.92, 0.62], 0, -0.05, 0.25, 0.2),
    follow: key([-0.2, 0.9, 0.66], 0, -0.07, 0.3, 0.22),
    second: 0.4,
  },
  // Straight up over the head, then the butt into the floor: the ring goes out from that point.
  'kandilci-ember': {
    wound: key([-0.2, 1.66, 0.26], 0, 1.57, 0, -0.22),
    hit: key([-0.2, 0.86, 0.48], 0, 1.57, 0, 0.3),
    follow: key([-0.2, 0.84, 0.48], 0, 1.54, 0, 0.34),
    second: 0.36,
  },
  // The lantern lifted high to look, then levelled and braced: the beam turns with it.
  'kandilci-scan': {
    wound: key([-0.26, 1.46, 0.36], 0, 1.0, 0, -0.3),
    hit: key([-0.22, 0.98, 0.54], 0, 0.04, 0, 0.16),
    follow: key([-0.22, 0.98, 0.54], 0, 0.04, 0, 0.16),
    second: -0.34,
  },
  // Lost and angry: wider and higher than the sweep.
  'kandilci-blind': sweep(-0.34, 0.3),
};

const canci: MoveSet = {
  'canci-sweep': sweep(-0.3),
  // Both hands over the head, then the whole weight into the floor.
  'canci-slam': {
    wound: key([-0.24, 1.6, -0.08], 0, 2.2, 0, -0.36),
    hit: key([-0.2, 0.9, 0.55], 0, -0.45, 0, 0.45),
    follow: key([-0.2, 0.74, 0.52], 0, -0.72, 0, 0.58),
    second: -0.28,
  },
  // Rung like a bell: from high on the side, across at chest height.
  'canci-wave': {
    wound: key([-0.6, 1.44, 0.06], -1.6, 0.85, -0.6, -0.12),
    hit: key([-0.18, 1.06, 0.52], 0, 0.3, 0.1, 0.1),
    follow: key([0.1, 1.0, 0.4], 1.2, 0.1, 0.5, 0.1),
    second: -0.3,
  },
  // Sledge head on the floor, bent over the haft, a hand to the ear: it is only listening.
  'canci-listen': still(key([-0.4, 0.96, 0.46], 0, -1.2, -0.34, 0.5, 0.45), { cup: 0.42 }),
  // Lowered like a ram and driven.
  'canci-charge': {
    wound: key([-0.5, 0.9, -0.3], -0.4, 0.1, -0.5, 0.3),
    hit: key([-0.22, 0.86, 0.55], 0, 0.02, 0, 0.55),
    follow: key([-0.22, 0.86, 0.55], 0, 0.02, 0, 0.55),
    second: -0.34,
  },
  'canci-strike': {
    wound: key([-0.56, 1.4, -0.1], -1.5, 1.2, -0.5, -0.2),
    hit: key([-0.2, 1.22, 0.52], 0, 0.35, 0.1, 0.18),
    follow: key([-0.14, 1.1, 0.5], 0.5, 0.05, 0.3, 0.2),
    second: -0.28,
  },
  'canci-toll': {
    wound: key([-0.3, 1.66, 0.1], 0, 1.75, 0, -0.3),
    hit: key([-0.3, 1.5, 0.45], 0, 0.8, 0, 0.05),
    follow: key([-0.3, 1.44, 0.45], 0, 0.62, 0, 0.1),
    second: -0.24,
  },
};

const zirhli: MoveSet = {
  // The long raise, out wide of the helmet so it can be read from any side; buried low, wrenched
  // out. The other hand keeps the shield.
  'heavy-chop': {
    wound: key([-0.72, 1.5, -0.06], -1.75, 1.1, -0.45, -0.22),
    hit: key([-0.26, 0.92, 0.58], 0, -0.35, 0.15, 0.42),
    follow: key([-0.22, 0.72, 0.54], 0, -0.75, 0.2, 0.6),
  },
};

// He works behind a tall cloth: every raise lifts the rods over it, so the wind-up is never hidden.
const hayali: MoveSet = {
  'hayali-thrust': {
    wound: key([-0.5, 1.58, -0.2], 0, 0.95, -0.55, -0.15),
    hit: key([-0.22, 0.98, 0.66], 0, -0.08, 0.3, 0.2),
    follow: key([-0.22, 0.96, 0.68], 0, -0.1, 0.34, 0.22),
  },
  'hayali-sweep': { ...sweep(0, 0.1), wound: key([-0.68, 1.54, -0.1], -1.85, 0.85, -0.75) },
  // Both rods lifted high, then dipped to the floor: the figures are stood up.
  'hayali-puppets': {
    wound: key([-0.5, 1.62, 0.28], -0.35, 1.35, 0, -0.26),
    hit: key([-0.42, 0.9, 0.56], -0.1, 0.1, 0, 0.3),
    follow: key([-0.42, 0.88, 0.56], -0.1, 0.05, 0, 0.32),
    left: 'mirror',
  },
  // Arms flung open, then shut in front: the cloth closes over his side.
  'hayali-swallow': {
    wound: key([-0.8, 1.56, 0.04], -1.5, 0.9, 0, -0.2),
    hit: key([-0.16, 1.1, 0.56], 0.5, 0.15, 0, 0.24),
    follow: key([-0.1, 1.06, 0.54], 0.7, 0.05, 0, 0.28),
    left: 'mirror',
  },
  'hayali-swap': still(key([-0.14, 1.16, 0.42], 0.75, 0.95, 0, 0.1), { left: 'mirror' }),
};

/** The karakoncolos has no AttackDef: its blow is timed here, for the game and the lab alike. */
export const BEAST_SWIPE = { windup: 200, active: 100, recover: 360 } as const;

const beast: MoveSet = {
  // Rears up off its knuckles, one arm high and wide, and rakes across.
  swipe: {
    wound: key([-0.86, 1.56, -0.12], -1.8, 0.9, -0.7, -0.62, -0.2),
    hit: key([-0.14, 0.86, 0.72], 0, 0, 0.3, 0.2),
    follow: key([0.34, 0.5, 0.56], 1.4, -0.3, 0.75, 0.3),
  },
};

const cirak: MoveSet = {
  // The bell held as high as the arm goes and shaken: the one thing to stop.
  ring: still(key([-0.68, 1.56, 0.16], 0, 1.57, 0.12, -0.14, -0.2), { shake: 0.55 }),
};

const fenerci: MoveSet = {
  // The lantern lifted to the dead lamp.
  relight: still(key([-0.7, 1.6, 0.52], 0, 1.2, 0, -0.12), { left: 'only' }),
};

export const MOVE_SETS = { kandilci, canci, hayali, cirak, fenerci, zirhli, beast } as const;

export const CARRIES = {
  // The effects layer hangs the lantern 0.72 m out from the body along the line to this hand: the hand
  // has to be out there for the lantern to be in it.
  lamp: { left: { grip: [0.84, 1.3, 0.34], dir: [0.1, 1, 0] }, swing: 0.02 },
  // Held high and wide: the hands and rods are what show over his curtain.
  rods: {
    right: { grip: [-0.76, 1.52, 0.34], dir: [-0.16, 0.95, 0.27] },
    left: { grip: [0.76, 1.52, 0.34], dir: [0.16, 0.95, 0.27] },
    swing: 0.08,
  },
  // The head of the sledge dragged along the floor at his side: a blind man feeling his way.
  sledge: { right: { grip: [-0.52, 0.82, 0.16], dir: [-0.5, -0.45, 0.74] }, swing: 0.1 },
  // A handbell held out clear of the smock, clapper down, so it is seen before it is rung.
  bell: { right: { grip: [-0.56, 0.86, 0.24], dir: [-0.1, 1, 0.1] }, swing: 0.1 },
  // Knuckles near the floor, swinging far: almost on all fours.
  beast: { right: { grip: [-0.56, 0.16, 0.6] }, left: { grip: [0.56, 0.16, 0.6] }, swing: 0.34 },
} as const satisfies Record<string, Carry>;
