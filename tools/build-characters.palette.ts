/**
 * Recolouring of the KayKit gradient atlases to the DESIGN palette. Every atlas is 8 × 4 swatches;
 * a swatch is `column,row` → [top colour, bottom colour].
 */
import sharp from 'sharp';

/** `'*'` paints every swatch that is not named: the source's own lightness in this colour. */
export type Swatches = Record<string, readonly [number, number]>;

const ATLAS = 256;
const COLS = 8;
const ROWS = 4;

/** Skin, hair and eye swatches shared by every human: muted, a little olive, never doll pink. */
const FLESH: Swatches = {
  '0,0': [0x96806e, 0x64503f],
  '1,0': [0x3a2b22, 0x1b130f],
  '2,0': [0x14191b, 0x000000],
  '6,3': [0x96806e, 0x64503f],
  '7,3': [0x96806e, 0x64503f],
};

/** A whole character in one family of colour: its own light and shade survive, skin stays skin. */
export const tinted = (colour: number): Swatches => ({ ...FLESH, '*': [colour, colour] });

/** The hero: soot-black and petrol cloth, copper trim, cold iron. */
export const HERO: Swatches = {
  ...FLESH,
  '0,0': [0x5c4a3e, 0x362920],
  '1,1': [0x273236, 0x0d1214], // hood, tunic, cape
  '0,1': [0x1c272a, 0x090d0f], // mask, sleeves, under layer
  '2,1': [0x2c3436, 0x121718],
  '3,1': [0x8b9493, 0x3f4746], // blade
  '4,1': [0x15191b, 0x08090a],
  '5,1': [0x4a2616, 0x231008],
  '6,1': [0x221912, 0x0d0907],
  '7,1': [0x1d1a19, 0x0b0909],
  '3,0': [0x4a5355, 0x22282a],
  '4,0': [0x1b2022, 0x0b0e0f],
  '5,0': [0x9a5628, 0x46220f], // copper belt and clasps
  '6,0': [0x231a13, 0x0f0a07],
  '7,0': [0x23201e, 0x0f0d0c],
  '7,2': [0x33201a, 0x140c09], // bracers
  '3,2': [0x181210, 0x090706], // boots
  '1,2': [0x3c2014, 0x1a0c06],
  '2,2': [0x1c140e, 0x0a0705],
};

/** Guild guard: dull ochre-brown cloth over browned iron. */
export const GUARD: Swatches = {
  ...FLESH,
  '3,0': [0x968970, 0x453d2d], // armour
  '4,0': [0x4a4234, 0x252119],
  '5,0': [0x8d5a30, 0x492b16],
  '6,0': [0x66462b, 0x2d1d10],
  '7,0': [0x665b45, 0x2e281d],
  '0,1': [0x94702c, 0x3f2c10], // cape and tabard
  '1,1': [0xb3a689, 0x6b6049],
  '2,1': [0x7d735e, 0x38332a],
  '3,1': [0x9d9a8c, 0x47463d], // sword, shield
  '4,1': [0xb98a38, 0x6d4a18], // badge
  '5,1': [0xa8622f, 0x552c14],
  '6,1': [0x55402a, 0x261b10],
  '7,1': [0x4b4036, 0x241e19],
  '0,2': [0x77704f, 0x383425],
  '1,2': [0x6b5334, 0x2f2315],
  '2,2': [0x584a33, 0x282115],
  '3,2': [0x46301f, 0x1f140c],
  '5,2': [0x8a7d62, 0x3f3829],
  '6,2': [0x6f4c2c, 0x2e1e10],
};

/** Guild crossbowman: darker olive-ochre with a bone collar, so it reads apart from the guard. */
export const RANGER: Swatches = {
  ...FLESH,
  '3,0': [0x848173, 0x3c3b33],
  '4,0': [0x40423a, 0x20211d],
  '5,0': [0x7b5a30, 0x3a2812],
  '6,0': [0x5a4a30, 0x282013],
  '7,0': [0x55502f, 0x211e10], // coat
  '0,1': [0x5a3a22, 0x24150c], // cape
  '1,1': [0x9d8f6e, 0x574d38],
  '2,1': [0xb7ab90, 0x6c6350],
  '3,1': [0x8f8f86, 0x3f403a],
  '4,1': [0x7d735e, 0x38332a],
  '5,1': [0x8d5a30, 0x42270f],
  '6,1': [0x503a26, 0x24180e],
  '7,1': [0x453a2e, 0x211b14],
  '0,2': [0x6d6448, 0x302c1e],
  '1,2': [0x9d8f6e, 0x4c4431],
  '2,2': [0x5b4327, 0x281c0e],
  '7,2': [0x66452a, 0x2c1c10],
  '3,2': [0x3c2a1c, 0x1a110b],
};

/** Kandilci, the lamp lighter: oil-stained black robe, waxed bone, copper and oxide red. */
export const LAMPLIGHTER: Swatches = {
  ...FLESH,
  '0,0': [0xa08973, 0x655040],
  '1,0': [0x6f665a, 0x2f2a24],
  '3,0': [0xb3a280, 0x62563f],
  '4,0': [0x34302b, 0x191613],
  '5,0': [0xb8672f, 0x5c2a10], // copper
  '6,0': [0x553a28, 0x241810],
  '7,0': [0x50483f, 0x262220],
  '0,1': [0xbf9a4c, 0x715621], // robe
  '1,1': [0x4a3a1c, 0x161006], // trim of the robe
  '2,1': [0x5d4a22, 0x1d1608], // cape
  '3,1': [0x9e9178, 0x4a4334],
  '4,1': [0x5a5047, 0x2a2521],
  '5,1': [0x8d5229, 0x45220e],
  '6,1': [0x55402a, 0x261b10],
  '7,1': [0x3f3430, 0x1d1816],
  '0,2': [0xb3a689, 0x6b6049],
  '1,2': [0x6a5020, 0x261b0a],
  '2,2': [0x8a5a2c, 0x3c240f],
  '3,2': [0x2f241d, 0x130e0b],
  '5,2': [0x7d735e, 0x38332a],
  '6,2': [0x4b3322, 0x20150d],
  '7,2': [0x5a3a26, 0x281910],
};

/** Hayalî: crimson kaftan, gold edges, bare brown hands. */
export const HAYALI: Swatches = {
  ...FLESH,
  '0,1': [0x9a2c24, 0x4a110e], // kaftan and sleeves
  '3,0': [0x74201f, 0x320b0c], // its front
  '5,0': [0xd6a94c, 0x7c5618], // gold trim
  '4,0': [0xc59a42, 0x6e4a14], // cuffs and hem
  '7,2': [0xa8876c, 0x6e5140], // hands
  '0,2': [0xd6a94c, 0x7c5618],
  '2,1': [0x5e1819, 0x22080a], // long over-coat
  '2,2': [0x2a1c18, 0x120b09],
  '7,1': [0x241a1c, 0x0f0a0b],
  '3,2': [0x3a2016, 0x1a0d08],
};

/** The cloth over the lower face. */
export const VEIL: Swatches = { '0,1': [0x2a2126, 0x0f0b0e] };

/** The rogue's hood and mask worn by the lamp lighter: greased cowl, grey hair, soot cloth. */
export const LAMPLIGHTER_HOOD: Swatches = {
  '0,0': [0x8a7462, 0x4e3e32], // weathered skin
  '1,0': [0xaaa598, 0x5c584e], // grey hair
  '2,0': [0x14191b, 0x000000],
  '1,1': [0x524222, 0x18120a], // hood
  '0,1': [0x2c261a, 0x100d08], // mask
};

/** The lamp post's wood, repainted as blackened iron (its atlas uses the Halloween swatch grid). */
export const IRON: Swatches = Object.fromEntries(
  Array.from({ length: 32 }, (_, i) => [`${i % 8},${Math.floor(i / 8)}`, [0x454a4c, 0x17191a] as const]),
);

const everywhere = (top: number, bottom: number): Swatches =>
  Object.fromEntries(Array.from({ length: 32 }, (_, i) => [`${i % 8},${Math.floor(i / 8)}`, [top, bottom] as const]));

/** Staff shaft: oiled oak. */
export const WOOD: Swatches = everywhere(0x6e4a2a, 0x2e1c0e);
/** Its ferrules: worn iron that catches the light, so the butt reads when it strikes. */
export const SHOD: Swatches = everywhere(0xa4adac, 0x4b5453);

/** Halloween lantern: black iron frame, copper cap; the glass swatch is relit by the renderer. */
export const LANTERN: Swatches = {
  '2,0': [0x3a3330, 0x141110],
  '3,0': [0x9c6236, 0x4a2a14],
  '2,3': [0xffd27a, 0xe08a2a],
};

const lerpChannel = (a: number, b: number, t: number, shift: number): number => {
  const from = (a >> shift) & 0xff;
  return Math.round(from + (((b >> shift) & 0xff) - from) * t);
};

/** Repaints an atlas; swatches the palette does not name become a dim neutral of their own lightness. */
export async function recolour(source: Uint8Array, swatches: Swatches): Promise<Uint8Array> {
  const { data } = await sharp(source)
    .resize(ATLAS, ATLAS, { kernel: 'nearest' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const cellW = ATLAS / COLS;
  const cellH = ATLAS / ROWS;
  for (let y = 0; y < ATLAS; y++) {
    for (let x = 0; x < ATLAS; x++) {
      const i = (y * ATLAS + x) * 3;
      const swatch = swatches[`${Math.floor(x / cellW)},${Math.floor(y / cellH)}`];
      if (swatch) {
        // Flat margins at both ends so mip levels do not bleed one swatch into the next.
        const t = Math.min(1, Math.max(0, ((y % cellH) / cellH - 0.08) / 0.84));
        data[i] = lerpChannel(swatch[0], swatch[1], t, 16);
        data[i + 1] = lerpChannel(swatch[0], swatch[1], t, 8);
        data[i + 2] = lerpChannel(swatch[0], swatch[1], t, 0);
      } else if (swatches['*']) {
        const lum = (0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!) / 165;
        for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.round(lum * ((swatches['*'][0] >> (16 - c * 8)) & 0xff)));
      } else {
        const lum = 0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!;
        data[i] = Math.round(lum * 0.42);
        data[i + 1] = Math.round(lum * 0.4);
        data[i + 2] = Math.round(lum * 0.36);
      }
    }
  }
  return sharp(data, { raw: { width: ATLAS, height: ATLAS, channels: 3 } })
    .png({ palette: true, compressionLevel: 9 })
    .toBuffer();
}
