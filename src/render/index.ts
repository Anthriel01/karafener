/** Owner: engineer C. Reads WorldView and events; contains no game rules. */
import * as THREE from 'three';
import { lerpVec } from '../core/math';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import type { Vec2 } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import { IsoCamera } from './camera';
import { PALETTE } from './placeholders';
import { SceneSync } from './SceneSync';

export interface GameRenderer {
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

export function createRenderer(canvas: HTMLCanvasElement, content: ContentIndex): GameRenderer {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  const moon = new THREE.DirectionalLight(0x9fc3d8, 1.4);
  moon.position.set(-6, 12, 4);
  scene.add(new THREE.HemisphereLight(0x8fb4c4, 0x1a1410, 1.1), moon);

  const camera = new IsoCamera(content.balance.presentation);
  const sync = new SceneSync(content);
  scene.add(sync.root);
  let floorHeight = 0;

  return {
    render(view, alpha) {
      const player = view.player;
      floorHeight = player.height;
      camera.follow(lerpVec(player.prevPos, player.pos, alpha), player.height);
      sync.update(view, alpha);
      gl.render(scene, camera.camera);
    },
    handleEvents: () => {},
    screenToGround(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return camera.unproject(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2,
        floorHeight,
      );
    },
    resize(width, height) {
      gl.setSize(width, height, false);
      camera.resize(width, height);
    },
    reset: () => sync.clear(),
    dispose() {
      sync.clear();
      gl.dispose();
    },
  };
}
