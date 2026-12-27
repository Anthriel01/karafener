/** Night ambience and the directional light that casts the shadows. Lamps use the simulation grid. */
import { Color, DirectionalLight, Group, HemisphereLight } from 'three';
import type { Vec2 } from '../../sim/contracts/types';
import type { WorldView } from '../../sim/contracts/view';

export const NIGHT = new Color(0x0a171c);
const SHADOW_HALF = 16;
const SHADOW_SIZE = 1024;

export class Atmosphere {
  readonly root = new Group();
  private readonly moon = new DirectionalLight(0x9cc4d6, 1.55);

  constructor() {
    this.root.add(new HemisphereLight(0x6f9aa8, 0x18191a, 1.25), this.moon, this.moon.target);
    this.moon.position.set(-9, 17, 4);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    this.moon.shadow.bias = -0.0012;
    this.moon.shadow.normalBias = 0.03;
    const cam = this.moon.shadow.camera;
    cam.left = cam.bottom = -SHADOW_HALF;
    cam.right = cam.top = SHADOW_HALF;
    cam.near = 1;
    cam.far = 60;
  }

  update(_view: WorldView, focus: Readonly<Vec2>, _dtMs: number): boolean {
    // Snapping to shadow texels keeps edges still while the camera glides.
    const texel = (SHADOW_HALF * 2) / SHADOW_SIZE;
    const x = Math.round(focus.x / texel) * texel;
    const z = Math.round(focus.z / texel) * texel;
    if (this.moon.target.position.x === x && this.moon.target.position.z === z) return false;
    this.moon.position.set(x - 9, 17, z + 4);
    this.moon.target.position.set(x, 0, z);
    return true;
  }

  dispose(): void {
    this.moon.dispose();
  }
}
