/** All positions are the centre of the footprint. The kit is packed in metres. */
export const kitUrl = 'models/environment/kandiye.glb';
export const quayTexture = 'textures/quay.webp';

function part(mesh: string, scale = 1, surface: 'floor' | 'wall' | 'prop' = 'prop', instancing = true) {
  return { mesh, url: kitUrl, scale, origin: 'bottom-centre', instancing, surface } as const;
}

export const saltUrl = 'models/environment/tuzhane.glb';
function salt(mesh: string, surface: 'floor' | 'wall' | 'prop' = 'prop', scale = 1) {
  return { ...part(mesh, scale, surface), url: saltUrl };
}

export const lateUrl = 'models/environment/perde.glb';
function late(mesh: string) {
  return { ...part(mesh), url: lateUrl };
}

export const manifest = {
  fringe: late('fringe'), valance: late('valance'), seat: late('seat'),
  ember: part('masonry'), coals: part('debris'), copper: part('pipe'),
  colonnade: late('colonnade'),
  fluted: late('fluted'),
  woven: late('woven'),
  votive: late('votive'),
  grille: late('grille'),
  fountain: late('fountain'),
  hedge: late('hedge'),
  flue: late('flue'),
  anvil: late('anvil'),
  workbench: late('workbench'),
  dummy: late('dummy'),
  shelf: late('shelf'),
  rack: late('rack'),
  book: late('book'),
  folio: late('folio'),
  gutter: late('gutter'),
  mouth: late('mouth'),
  cloth: late('cloth'),
  wax: late('wax'),
  bell: late('bell'),
  sledge: late('sledge'),
  'floor/salt': salt('crust', 'floor'),
  'floor/crust': salt('frost', 'floor'),
  pan: salt('pan', 'wall'), hook: salt('hook'), mill: salt('mill'), paddles: salt('paddles'),
  timber: salt('timber'), shutter: salt('shutter', 'wall'), shutterDoor: salt('shutterDoor', 'wall'),
  vent: salt('vent', 'wall'), crystals: salt('crystals'), scatter: salt('scatter'),
  dam: salt('dam'), leanTo: salt('leanTo', 'wall'), spade: salt('spade', 'prop', 0.63),
  rail: salt('rail'), kilnRoof: salt('kilnRoof', 'wall'), gable: salt('gable', 'wall'),
  brace: salt('brace'), truss: salt('truss', 'wall'), saltPile: salt('saltPile'),
  pail: salt('pail', 'prop', 1.35), chain: salt('chain'),
  'floor/stone': part('paving', 1, 'floor'),
  'floor/chipped': part('chipped', 1, 'floor'),
  'floor/drain': part('drain', 1, 'floor'),
  'floor/wood': part('boards', 1, 'floor'),
  plinth: part('plinth', 1, 'wall'),
  quay: part('dockwall', 1, 'wall'),
  ledge: part('cornice', 1, 'wall'),
  stone: part('masonry', 1, 'wall'),
  arch: part('arch', 1, 'wall'),
  lattice: part('lattice', 1, 'wall'),
  door: part('door', 1, 'wall'),
  stairs: part('stairs', 1, 'wall'),
  pier: part('pier', 1, 'wall'),
  column: part('column', 1, 'wall'),
  shutters: part('shutters', 3, 'wall'),
  awning: part('awning', 3, 'wall'),
  tiles: part('tiles', 1, 'wall'),
  vine: part('vine', 1, 'wall'),
  plaster: part('plaster', 1, 'wall'),
  stoneTrim: part('stoneTrim', 1, 'wall'),
  hip: part('hip', 4, 'wall'),
  turret: part('turret', 4, 'wall'),
  tower: part('tower', 4, 'wall'),
  chimney: part('chimney', 2.4, 'wall'),
  runner: part('runner'),
  scroll: part('scroll'),
  banner: part('banner', 0.8),
  cypress: part('cypress', 1.7),
  pipe: part('pipe'),
  lamp: part('lamp'),
  lantern: part('lantern'),
  lampGlass: part('lampGlass', 1, 'prop', false),
  lanternGlass: part('lanternGlass', 1, 'prop', false),
  basket: part('basket', 2.3),
  bale: part('bale', 2),
  box: part('box', 0.67),
  stack: part('stack', 0.82),
  cask: part('cask', 0.56),
  tun: part('tun', 0.85),
  weighing: part('weighing', 0.8),
  cart: part('cart', 2.3),
  cauldron: part('cauldron', 2),
  sack: part('sack'),
  rope: part('rope'),
  jar: part('jar'),
  debris: part('debris', 0.5),
  jetty: part('jetty'),
  skiff: part('skiff'),
  ship: part('ship'),
  window: part('plane', 1, 'wall'),
  sea: part('plane', 1, 'floor', false),
} as const;

export type AssetKey = keyof typeof manifest;
export const isAsset = (key: string): key is AssetKey => Object.hasOwn(manifest, key);

export const fixtures = {
  'street-lamp': { type: 'post', height: 2.03 },
  'wall-lamp': { type: 'sconce', height: 1.77 },
  brazier: { type: 'bowl', height: 1.18 },
} as const;
