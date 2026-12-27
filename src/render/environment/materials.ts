import * as T from 'three';
import type { LightMaterialPatcher } from '../contracts';
import { manifest, type AssetKey } from '../../content/environment/manifest';

/** Chain after the grid patch. Clip an occluder only along the camera ray to the player's torso. */
export function materials(patcher: LightMaterialPatcher, cobbles: T.Texture, leaves: T.Texture, brine: T.Texture | null, gateX: number) {
  const time = { value: 0 };
  const focus = { value: new T.Vector3() };
  const cache = new Map<string, T.MeshLambertMaterial>();
  /**
   * `single`: for a plain mesh. A material on both plain and instanced meshes makes three look its
   * program up again at every switch, every frame.
   */
  const get = (key: AssetKey, line?: string, single = false) => {
    const { surface } = manifest[key];
    const glass = key === 'lampGlass' || key === 'lanternGlass';
    const salt = key === 'floor/salt' || key === 'floor/crust';
    const wet = surface === 'floor' && key !== 'floor/wood' && key !== 'sea';
    const cargo = ['box', 'stack', 'bale', 'weighing', 'jar', 'cauldron', 'tun', 'cart', 'cask', 'sack'].includes(key);
    const special = key === 'stairs' || key === 'runner' || key === 'scroll' || key === 'sea' || key === 'window' || key === 'pipe' || key === 'vine';
    const id = (single ? 'single/' : '') + (glass ? 'glass/' + line : salt ? 'salt' : cargo ? 'cargo' : special ? key : wet ? 'cobbles' : surface);
    const cached = cache.get(id);
    if (cached) return cached;
    const m = new T.MeshLambertMaterial({
      vertexColors: key !== 'window' && key !== 'sea',
      map: salt ? brine : wet ? cobbles : null,
    });
    if (cargo) m.color.setRGB(0.54, 0.79, 0.96);
    if (key === 'scroll') {
      m.emissive.setHex(0xb3e2f2);
      m.emissiveIntensity = 0.55;
    }
    if (key === 'stairs') {
      m.emissive.setHex(0x8aaabd);
      m.emissiveIntensity = 0.23;
    }
    if (key === 'vine') {
      m.map = leaves;
      m.alphaTest = 0.5;
      m.side = T.DoubleSide;
    }
    if (key === 'window') {
      m.side = T.DoubleSide;
      m.color.setHex(0x4e4235);
      m.emissive.setHex(0x916e4d);
      m.emissiveIntensity = 0.39;
    }
    if (glass) {
      m.emissive.setHex(0xffae44);
      m.emissiveIntensity = 2.2;
      m.color.setHex(0x392b18);
    }
    if (key === 'pipe') {
      m.color.setRGB(0.22, 0.69, 0.94);
    }
    patcher.patch(m, surface);
    const original = m.onBeforeCompile;
    const program = m.customProgramCacheKey();
    const cut = !glass && !special && surface !== 'floor';
    // The sim has no playable cells outside the quay. Fade the clamped border into the harbour.
    m.customProgramCacheKey = () => program + (key === 'stairs' ? ':steps' : cargo ? ':cargo' : salt ? ':salt' : key === 'pipe' ? ':pipe' : '') + (cut ? ':cut' : key === 'sea' ? ':tide' : ':quay');
    m.onBeforeCompile = (shader, renderer) => {
      original.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('float kfTwilight =', `
        vec2 beyond = abs(kfAt - uKfXform.xy - 0.5 / uKfXform.zw) - 0.5 / uKfXform.zw;
        kfI *= ${key === 'sea' ? '0.' : '1. - smoothstep(0., 0.65, max(beyond.x, beyond.y))'};
        float kfTwilight =`);
      if (key === 'stairs') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          totalEmissiveRadiance *= (1. - smoothstep(0.6, 4.1, -vKfWorld.z)) * (1. - abs(normalize(vKfNormal).x));`);
      }
      if (cargo || key === 'pipe' || salt) {
        const gain = cargo ? '0.54' : salt ? '0.69' : '0.29';
        shader.fragmentShader = shader.fragmentShader.replace('float kfAmount =', 'float kfAmount = ' + gain + ' *');
        if (cargo) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 grey = vec3(dot(outgoingLight, vec3(0.3, 0.59, 0.11)));
          outgoingLight = mix(outgoingLight, grey, 0.28);
          #include <opaque_fragment>`);
      }
      if (surface === 'floor' && key !== 'sea') {
        shader.uniforms.uGateX = { value: gateX };
        shader.fragmentShader = 'uniform float uGateX;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
          float run = max(0., vKfWorld.z);
          float side = abs(vKfWorld.x - uGateX - 0.19 * run);
          float spill = (1. - smoothstep(0.86, 1.08 + run * 0.27, side)) * (1. - smoothstep(0., 3.6, run));
          outgoingLight += vec3(0.21, 0.35, 0.42) * spill * (1. - kfGate) * (0.46 + diffuseColor.r);
          #include <opaque_fragment>`);
      }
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
      shader.fragmentShader = 'varying vec3 vQuay; uniform vec3 uFocus; uniform float uTide; uniform sampler2D uRipples;\n' + shader.fragmentShader;
      if (cut) shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        vec2 ray = vQuay.xz - uFocus.xy;
        float depth = (ray.x + ray.y) * 0.5;
        float height = vQuay.y - depth - uFocus.z;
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
  const glint = () => {
    const scroll = cache.get('scroll');
    if (scroll) scroll.emissiveIntensity = 0.36 + 0.73 * Math.pow(0.5 + 0.5 * Math.sin(time.value * 2.65), 12);
  };
  return { get, time, focus, glint, dispose() { cache.forEach(m => m.dispose()); cobbles.dispose(); leaves.dispose(); brine?.dispose(); } };
}
