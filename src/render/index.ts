/** Owner: engineer C. Reads WorldView and events; contains no game rules. */
import * as THREE from 'three';
import { lerp } from '../core/math';
import arbaletciSet from '../content/animsets/arbaletci';
import guardSet from '../content/animsets/guard';
import kandilciSet from '../content/animsets/kandilci';
import playerSet from '../content/animsets/player';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import type { LevelDef } from '../sim/contracts/level';
import { PLAYER_ID, type Vec2 } from '../sim/contracts/types';
import { ABSORB_BEATS, FINALE } from '../content/animsets/data/timing';
import type { WorldView } from '../sim/contracts/view';
import { IsoCamera } from './camera';
import { loadCharacterAssets, type CharacterAssets } from './characters/assets';
import { CharacterLayer } from './characters/CharacterLayer';
import { createLanternProp } from './characters/lantern';
import type { BuildEnvironment, EnvironmentView } from './contracts';
import { Atmosphere, NIGHT } from './light/atmosphere';
import { DeathVeil } from './light/deathVeil';
import { QualityLadder, type Quality } from './light/quality';
import { Resolve } from './light/resolve';
import { ProgramSettler } from './light/programs';
import { ShadowChanges } from './light/shadowChanges';
import { LightGrid } from './light/lightGrid';
import { createPatcher } from './light/patcher';
import { skipHiddenMatrices } from './matrices';
import { createPlaceholderEnvironment } from './placeholders';
import { Vfx, type VfxFrame } from './vfx';

export interface RenderOptions {
  screenShake: boolean;
  reduceFlashes: boolean;
  quality?: Quality;
}

export interface GameRenderer {
  /** Player settings; takes effect at once. */
  setOptions?(options: Partial<RenderOptions>): void;
  /** The death moment: lights go out, `progress` 0..1, the one on `killer` stays; 0 restores. */
  setDeathFade?(progress: number, killer: Readonly<Vec2> | null): void;
  /** Draws one frame; `alpha` interpolates between prevPos and pos. */
  render(view: WorldView, alpha: number, frameMs: number): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  /** Client coordinates → ground point under the cursor. */
  screenToGround(clientX: number, clientY: number): Vec2;
  resize(width: number, height: number): void;
  /** Forget the current scene (new simulation). */
  reset(): void;
  dispose(): void;
}

/** The environment module is optional at build time: without it the placeholder level is drawn. */
const environmentModules = import.meta.glob<{ buildEnvironment: BuildEnvironment }>('./environment/index.ts');

const sets = new Map([playerSet, guardSet, arbaletciSet, kandilciSet].map((set) => [set.id, set]));

export function createRenderer(canvas: HTMLCanvasElement, content: ContentIndex): GameRenderer {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  gl.shadowMap.enabled = true;
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.type = THREE.PCFShadowMap;

  const resolve = new Resolve();
  const quality = new QualityLadder();
  // The canvas shrinks with it, which costs one frame of some 55 ms. A canvas kept at full size would cost
  // the slow machine 2 ms of every frame instead (measured), and it is slow machines that step down.
  const applyScale = () => {
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * quality.scale);
    resolve.resize(canvas.width, canvas.height);
  };
  const shadows = new ShadowChanges();
  gl.info.autoReset = false;
  const scene = new THREE.Scene();
  skipHiddenMatrices(scene);
  scene.background = NIGHT;
  const atmosphere = new Atmosphere();
  scene.add(atmosphere.root);

  const grid = new LightGrid(content.balance.light);
  const patcher = createPatcher(grid.uniforms);
  const camera = new IsoCamera(content.balance.presentation);
  const pitch = THREE.MathUtils.degToRad(content.balance.presentation.cameraPitchDeg);
  const veil = new DeathVeil();
  scene.add(veil.mesh);
  let deathFade = 0;
  let deathKiller: Readonly<Vec2> | null = null;
  /** Last room shown from its way out; a retry of the same room skips the glide. */
  let introduced = '';
  const skipIntro = (event: Event): void => {
    if (!(event instanceof KeyboardEvent && event.repeat)) camera.skipGlide();
  };
  window.addEventListener('keydown', skipIntro);
  window.addEventListener('pointerdown', skipIntro);

  let assets: CharacterAssets | null = null;
  let characters: CharacterLayer | null = null;
  let vfx: Vfx | null = null;
  let environment: EnvironmentView | null = null;
  let level: LevelDef | null = null;
  let floorHeight = 0;
  let needsCompile = false;
  const settler = new ProgramSettler(gl);
  const options: RenderOptions = { screenShake: true, reduceFlashes: false };
  const applyOptions = (): void => {
    if (characters) characters.flashScale = options.reduceFlashes ? 0.3 : 1;
    vfx?.setReducedFlashes(options.reduceFlashes);
  };
  let disposed = false;
  const feet = new THREE.Vector3();
  const lantern = new THREE.Vector3();
  const noLamps = new Map<string, THREE.Object3D>();
  let effects: VfxFrame | undefined;

  loadCharacterAssets()
    .then((loaded) => {
      assets = loaded;
    })
    .catch((error: unknown) => console.error('character assets failed to load', error));

  const show = (next: EnvironmentView): void => {
    environment = next;
    scene.add(next.root);
    needsCompile = true;
  };

  /**
   * Compiled shaders outlive the materials of one try: otherwise every restart links them all again.
   * Only three's own kinds, whose key is the same next time; a ShaderMaterial's key (it starts with a
   * number) dies with its last user, so those are kept by `firstVfx`.
   */
  const kept = new WeakSet<object>();
  /** Never shown again: it only keeps the effects' shaders alive for the next ones. */
  let firstVfx: Vfx | null = null;
  const keepPrograms = (): void => {
    for (const program of gl.info.programs ?? []) {
      if (kept.has(program) || /^\d/.test(program.cacheKey)) continue;
      kept.add(program);
      program.usedTimes++;
    }
  };

  const dropEnvironment = (): void => {
    keepPrograms();
    environment?.dispose();
    environment?.root.removeFromParent();
    environment = null;
  };

  /** While the kit loads the room stays ink; grey boxes only stand in when there is no kit at all. */
  const buildLevel = (next: LevelDef): void => {
    level = next;
    dropEnvironment();
    const fallback = (): void => show(createPlaceholderEnvironment(next, content.balance.presentation, patcher));
    const load = environmentModules['./environment/index.ts'];
    if (!load) return fallback();
    load()
      .then((module) => module.buildEnvironment(next, patcher))
      .then((built) => {
        // The level may have changed while the kit was loading.
        if (disposed || level !== next) return built.dispose();
        dropEnvironment();
        show(built);
      })
      .catch((error: unknown) => {
        console.error('environment failed to build', error);
        if (!disposed && level === next) fallback();
      });
  };

  const spawn = (): void => {
    if (!assets || characters) return;
    characters = new CharacterLayer(content, assets, patcher, sets);
    const arrow = assets.models.get('hero')!.getObjectByName('prop_arrow')!.children[0]!.clone(true);
    arrow.scale.multiplyScalar(0.8);
    vfx = new Vfx(content, grid.uniforms, arrow, createLanternProp(assets.lantern, patcher), assets);
    scene.add(characters.root, vfx.root);
    applyOptions();
    needsCompile = true;
  };

  const clearActors = (): void => {
    keepPrograms();
    // Nobody else frees the bone textures. Before `dispose` takes the bodies off the root.
    characters?.root.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
    });
    characters?.dispose();
    if (vfx) {
      vfx.root.removeFromParent();
      if (firstVfx) vfx.dispose();
      else firstVfx = vfx;
    }
    characters = null;
    effects = undefined;
    vfx = null;
  };

  /** The light's own timing: a snuffed lamp is inhaled, a boss's last fire outlasts the body a moment. */
  const stageLight = (events: readonly SimEvent[], view: WorldView): void => {
    for (const event of events) {
      if (event.type === 'ability:absorbed' && event.kind !== 'echo') {
        const { inhale, flow, close } = ABSORB_BEATS;
        grid.stage(inhale, 0.22, inhale + flow, close);
      } else if (event.type === 'death' && view.actors.some((a) => a.id === event.actorId && a.isBoss)) {
        grid.stage(0, 0, FINALE.still + FINALE.pullSpan, FINALE.dark);
      }
    }
  };

  /** The first moving frame of a new room starts on its exit; any input cuts to the hero. */
  const introduce = (view: WorldView): void => {
    const player = view.player;
    // A gamepad raises no DOM events: a moving or acting hero counts as input.
    if (camera.gliding && (player.action || Math.hypot(player.pos.x - player.prevPos.x, player.pos.z - player.prevPos.z) > 0.01)) {
      camera.skipGlide();
    }
    if (view.tick === 0 || view.level.id === introduced) return;
    introduced = view.level.id;
    const exit = view.level.exits[0]?.rect;
    if (exit) camera.glideFrom({ x: exit.x + exit.w / 2, z: exit.z + exit.d / 2 }, player.height);
  };

  scene.onBeforeRender = () => {
    if (characters && shadows.changed(characters.root)) gl.shadowMap.needsUpdate = true;
  };

  const renderer: GameRenderer = {
    setDeathFade(progress, killer) {
      deathFade = progress;
      deathKiller = killer;
    },
    setOptions(next) {
      if (next.quality && quality.set(next.quality)) applyScale();
      Object.assign(options, next);
      applyOptions();
    },
    render(view, alpha, frameMs) {
      const started = import.meta.env.DEV ? performance.now() : 0;
      const dtMs = Math.min(100, Math.max(0, frameMs));
      // A run's own copy of a room looks like the room.
      const room = view.level.room ?? view.level;
      if (room !== level) {
        clearActors();
        grid.reset();
        camera.snap();
        quality.reset();
        buildLevel(room);
      } else if (environment && characters && !needsCompile && quality.sample(frameMs)) applyScale();
      spawn();
      const player = view.player;
      floorHeight = player.height;
      feet.set(lerp(player.prevPos.x, player.pos.x, alpha), player.height, lerp(player.prevPos.z, player.pos.z, alpha));
      introduce(view);
      camera.follow(feet, player.aim, player.height, dtMs);
      if (atmosphere.update(view, camera.centre, dtMs)) gl.shadowMap.needsUpdate = true;
      grid.update(view.light, dtMs);
      environment?.update(view, dtMs);
      if (characters && vfx) {
        characters.update(view, alpha, dtMs);
        characters.flamePosition(lantern);
        effects ??= { view, alpha, dtMs, feet, lantern, forward: camera.forward, scenery: null, figures: characters };
        effects.view = view;
        effects.alpha = alpha;
        effects.dtMs = dtMs;
        effects.scenery = environment?.root ?? null;
        vfx.update(effects);
      }
      if (needsCompile) {
        needsCompile = false;
        resolve.compile(gl, scene, camera.camera);
        settler.start();
        gl.shadowMap.needsUpdate = true;
      }
      settler.step();
      veil.update(view, camera.camera, pitch, deathFade, deathKiller);
      gl.info.reset();
      resolve.render(gl, scene, camera.camera);
      if (import.meta.env.DEV) {
        const { calls, triangles } = gl.info.render;
        canvas.dataset.stats = `${calls} ${triangles} ${(performance.now() - started).toFixed(2)}`;
      }
    },
    handleEvents(events, view) {
      stageLight(events, view);
      characters?.handleEvents(events, view);
      vfx?.handleEvents(events, view, environment?.lampAnchors ?? noLamps);
      if (!options.screenShake) return;
      for (const event of events) {
        if (event.type === 'hit') {
          camera.shake(event.targetId === PLAYER_ID ? (event.heavy ? 0.24 : 0.16) : event.heavy ? 0.13 : 0.05);
        } else if (event.type === 'takedown') camera.shake(0.12);
        else if (event.type === 'blocked') camera.shake(0.08);
      }
    },
    screenToGround(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return camera.unproject(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2,
        floorHeight,
      );
    },
    resize(width, height) {
      quality.reset();
      gl.setSize(width, height, false);
      resolve.resize(canvas.width, canvas.height);
      camera.resize(width, height);
    },
    reset() {
      // A new simulation: fresh actors and light, but a retry keeps the room it already built.
      clearActors();
      grid.reset();
      camera.snap();
      deathFade = 0;
    },
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', skipIntro);
      window.removeEventListener('pointerdown', skipIntro);
      veil.dispose();
      clearActors();
      firstVfx?.dispose();
      environment?.dispose();
      atmosphere.dispose();
      patcher.dispose();
      grid.dispose();
      resolve.dispose();
      gl.dispose();
    },
  };
  return renderer;
}
