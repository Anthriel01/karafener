/**
 * Makes standard/lambert materials read the sim light grid: dirty saffron where the grid says light,
 * with an edge on the band thresholds and a cool rim so silhouettes stay legible.
 */
import { Color, DataTexture, LinearFilter, RedFormat, RepeatWrapping, UnsignedByteType, type Material } from 'three';
import type { LightMaterialPatcher, SurfaceKind } from '../contracts';
import type { GridUniforms } from './lightGrid';

export const SAFFRON = new Color(0xe0a03a);
const RIM = new Color(0x4f8fa6);
const COPPER = new Color(0xc9713c);

const BOOST_BY_KIND: Record<SurfaceKind, number> = { character: 0.9, prop: 1.4, wall: 1.5, floor: 1.7 };
const RIM_BY_KIND: Record<SurfaceKind, number> = { character: 1, prop: 0.16, wall: 0.06, floor: 0 };

const VERTEX_PARS = `
varying vec3 vKfWorld;
varying vec3 vKfNormal;
`;

const VERTEX = `
vec4 kfWorld = vec4(transformed, 1.0);
vec3 kfNormal = vec3(objectNormal);
#ifdef USE_BATCHING
  kfWorld = batchingMatrix * kfWorld;
  kfNormal = mat3(batchingMatrix) * kfNormal;
#endif
#ifdef USE_INSTANCING
  kfWorld = instanceMatrix * kfWorld;
  kfNormal = mat3(instanceMatrix) * kfNormal;
#endif
kfWorld = modelMatrix * kfWorld;
vKfWorld = kfWorld.xyz;
vKfNormal = mat3(modelMatrix) * kfNormal;
`;

const NOISE_SIZE = 256;
const FRAGMENT_PARS = `
uniform sampler2D uKfGrid;
uniform vec4 uKfXform;
uniform vec2 uKfBands;
uniform vec3 uKfSaffron;
uniform vec3 uKfRim;
uniform vec3 uKfCopper;
uniform float uKfRimStrength;
uniform float uKfInk;
uniform float uKfGlint;
uniform float uKfFlash;
uniform float uKfBoost;
varying vec3 vKfWorld;
varying vec3 vKfNormal;
uniform sampler2D uKfNoise;
/** Value noise: the lattice lives in a texture; the smoothstep moves the bilinear tap. */
float kfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture2D(uKfNoise, (i + f + 0.5) * ${(1 / NOISE_SIZE).toFixed(8)}).r;
}
`;

/** The same hash as the shader, once per lattice point instead of four times per pixel. */
function latticeNoise(): DataTexture {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE);
  for (let z = 0; z < NOISE_SIZE; z++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
      data[z * NOISE_SIZE + x] = Math.round((h - Math.floor(h)) * 255);
    }
  }
  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RedFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Runs before the light loop: the grid value in front of the surface. */
const SAMPLE = `
vec3 kfN = normalize(vKfNormal);
vec2 kfAt = vKfWorld.xz + kfN.xz * 0.3;
float kfI = texture2D(uKfGrid, (kfAt - uKfXform.xy) * uKfXform.zw).r;
float kfTwilight = smoothstep(uKfBands.x - 0.02, uKfBands.x + 0.02, kfI);
float kfLit = smoothstep(uKfBands.y - 0.022, uKfBands.y + 0.022, kfI);
float kfGate = smoothstep(uKfBands.x * 0.5, uKfBands.y, kfI);
`;

const SHADE = `
{
  // Unlit pixels, most of the night, take no grime: nothing below is multiplied by it there.
  float kfGrime = 0.0;
  if (kfI > 0.001) kfGrime = kfNoise(kfAt * 1.9) * 0.66 + kfNoise(kfAt * 6.1) * 0.34;
  float kfAmount = (kfTwilight * 0.22 + kfLit * 0.42 + kfI * 0.42) * (0.82 + 0.36 * kfGrime);
  // Lamp light dies out up the walls.
  kfAmount *= 1.0 - 0.75 * smoothstep(1.4, 3.2, vKfWorld.y);
  outgoingLight += (diffuseColor.rgb * uKfBoost + 0.022) * uKfSaffron * kfAmount;
  #ifdef SURFACE_FLOOR
    float kfWidth = max(fwidth(kfI), 1e-4);
    float kfEdge = 1.0 - smoothstep(0.7, 1.9, abs(kfI - uKfBands.y) / kfWidth);
    float kfRimEdge = 1.0 - smoothstep(0.5, 1.5, abs(kfI - uKfBands.x) / kfWidth);
    float kfFlat = step(0.7, kfN.y);
    outgoingLight += uKfSaffron * kfFlat * (kfEdge * 0.13 + kfRimEdge * 0.045) * (0.7 + 0.6 * kfGrime);
  #else
  float kfFresnel = 1.0 - clamp(abs(normal.z), 0.0, 1.0);
  // A thin line at the silhouette, not a wash over the body.
  float kfRim = smoothstep(0.58, 0.92, kfFresnel);
  #ifdef SURFACE_BODY
  // In a lamp pool the contour turns to ink instead, so ochre cloth does not melt into lit stone.
  outgoingLight *= 1.0 - uKfInk * 0.75 * smoothstep(0.6, 0.82, kfFresnel) * kfTwilight;
  #endif
  outgoingLight += uKfRim * kfRim * uKfRimStrength * (1.0 - 0.85 * kfLit) * 0.85;
  #ifdef SURFACE_BODY
  // Watchmen: a dull glint on the pale metal of helmet, blade and shield, even in the dark.
  float kfMetal = smoothstep(0.2, 0.3, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
  float kfSpec = pow(clamp(dot(normal, vec3(-0.34, 0.68, 0.65)), 0.0, 1.0), 10.0);
  outgoingLight += vec3(0.3, 0.42, 0.46) * kfSpec * kfMetal * uKfGlint * (1.0 - 0.6 * kfLit);
  outgoingLight += uKfCopper * uKfFlash * (0.18 + kfRim * 1.5);
  #endif
  #endif
}
`;

export function createPatcher(grid: GridUniforms): LightMaterialPatcher & { dispose(): void } {
  const shared = {
    uKfSaffron: { value: SAFFRON },
    uKfRim: { value: RIM },
    uKfCopper: { value: COPPER },
    uKfNoise: { value: latticeNoise() },
  };
  return {
    dispose() { shared.uKfNoise.value.dispose(); },
    patch(material: Material, kind: SurfaceKind): void {
      const flash = (material.userData.kfFlash ??= { value: 0 }) as { value: number };
      const rim = { value: RIM_BY_KIND[kind] };
      const boost = { value: BOOST_BY_KIND[kind] };
      const ink = { value: kind === 'character' ? 1 : 0 };
      const glint = { value: material.userData.kfGlint ? 1 : 0 };
      material.onBeforeCompile = (shader) => {
        // Unlit materials (basic, sprites) carry no normals and keep their own look.
        if (!shader.fragmentShader.includes('#include <lights_fragment_begin>')) return;
        Object.assign(shader.uniforms, grid, shared, { uKfFlash: flash, uKfRimStrength: rim, uKfBoost: boost, uKfInk: ink, uKfGlint: glint });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>${VERTEX_PARS}`)
          .replace('#include <project_vertex>', `#include <project_vertex>${VERTEX}`);
        // Only characters flash, glint and turn to ink at the contour; floors have no contour at all.
        const define = kind === 'floor' ? '#define SURFACE_FLOOR\n' : kind === 'character' ? '#define SURFACE_BODY\n' : '';
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `${define}#include <common>${FRAGMENT_PARS}`)
          .replace('#include <lights_fragment_begin>', `${SAMPLE}#include <lights_fragment_begin>`)
          .replace('#include <opaque_fragment>', `${SHADE}#include <opaque_fragment>`);
      };
      material.customProgramCacheKey = () => `kf-${kind === 'floor' || kind === 'character' ? kind : 'body'}`;
    },
  };
}
