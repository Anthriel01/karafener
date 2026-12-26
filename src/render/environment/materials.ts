import * as T from 'three';
import type { LightMaterialPatcher } from '../contracts';
import { manifest, type AssetKey } from '../../content/environment/manifest';

/** Chain after the grid patch. Clip an occluder only along the camera ray to the player's torso. */
export function materials(patcher: LightMaterialPatcher, cobbles: T.Texture, leaves: T.Texture) {
  const time = { value: 0 };
  const focus = { value: new T.Vector2() };
  const cache = new Map<string, T.MeshStandardMaterial>();
  const get = (key: AssetKey, line?: string) => {
    const { surface } = manifest[key];
    const glass = key === 'lampGlass' || key === 'lanternGlass';
    const wet = surface === 'floor' && key !== 'floor/wood' && key !== 'sea';
    const special = key === 'runner' || key === 'scroll' || key === 'sea' || key === 'window' || key === 'pipe' || key === 'vine';
    const id = glass ? 'glass/' + line : special ? key : wet ? 'cobbles' : surface;
    const cached = cache.get(id);
    if (cached) return cached;
    const m = new T.MeshStandardMaterial({ vertexColors: key !== 'window' && key !== 'sea',
      map: wet ? cobbles : null, roughness: wet ? 0.71 : 0.93 });
    if (key === 'runner' || key === 'scroll') {
      m.emissive.setHex(key === 'runner' ? 0x215760 : 0x956332);
      m.emissiveIntensity = 0.56;
    }
    if (key === 'vine') {
      m.map = leaves;
      m.alphaTest = 0.5;
      m.side = T.DoubleSide;
    }
    if (key === 'window') {
      m.side = T.DoubleSide;
      m.color.setHex(0x6c5134);
      m.emissive.setHex(0xc67935);
      m.emissiveIntensity = 0.75;
    }
    if (glass) {
      m.emissive.setHex(0xffae44);
      m.emissiveIntensity = 2.2;
      m.color.setHex(0x392b18);
    }
    if (key === 'pipe') {
      m.roughness = 0.42;
      m.metalness = 0.15;
      m.emissive.setHex(0x612707);
      m.emissiveIntensity = 0.25;
    }
    patcher.patch(m, surface);
    const original = m.onBeforeCompile;
    const program = m.customProgramCacheKey();
    const cut = !glass && !special && surface !== 'floor';
    // The sim has no playable cells outside the quay. Fade the clamped border into the harbour.
    m.customProgramCacheKey = () => program + (cut ? ':cut' : key === 'sea' ? ':tide' : ':quay');
    m.onBeforeCompile = (shader, renderer) => {
      original.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('float kfTwilight =', `
        vec2 beyond = abs(kfAt - uKfXform.xy - 0.5 / uKfXform.zw) - 0.5 / uKfXform.zw;
        kfI *= ${key === 'sea' ? '0.' : '1. - smoothstep(0., 0.65, max(beyond.x, beyond.y))'};
        float kfTwilight =`);
      if (!cut && key !== 'sea') return;
      shader.uniforms.uTide = time;
      shader.uniforms.uRipples = { value: cobbles };
      shader.uniforms.uFocus = focus;
      shader.vertexShader = 'varying vec3 vQuay;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 quayPos = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          quayPos = instanceMatrix * quayPos;
        #endif
        vQuay = (modelMatrix * quayPos).xyz;
        #include <project_vertex>`);
      shader.fragmentShader = 'varying vec3 vQuay; uniform vec2 uFocus; uniform float uTide; uniform sampler2D uRipples;\n' + shader.fragmentShader;
      if (cut) shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        vec2 ray = vQuay.xz - uFocus;
        float depth = (ray.x + ray.y) * 0.5;
        float height = vQuay.y - depth;
        if (depth > 0.1 && abs(ray.x - ray.y) < 0.84 && height > 0.04 && height < 2.08
            && mod(gl_FragCoord.x + gl_FragCoord.y * 2., 4.) > 0.5) discard;`);
      else shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = vQuay.xz;
        vec2 drift = vec2(.007, -.012) * uTide;
        float swell = sin(1.1 * p.x + .7 * p.y + .46 * uTide);
        vec2 q = vec2(.55 * (p.x - p.y), p.x + p.y + .22 * swell);
        float a = texture2D(uRipples, q * vec2(.045, .23) + drift).r;
        float b = texture2D(uRipples, q * vec2(.036, .12) - drift).r;
        float chop = a + b + .04 * swell;
        diffuseColor.rgb = mix(vec3(.006,.024,.044), vec3(.027,.095,.123),
          smoothstep(.71,1.28,chop));
        diffuseColor.rgb += vec3(.06,.12,.14) * smoothstep(1.23,1.44,chop);`);
    };
    cache.set(id, m);
    return m;
  };
  return { get, time, focus, dispose() { cache.forEach(m => m.dispose()); cobbles.dispose(); leaves.dispose(); } };
}
